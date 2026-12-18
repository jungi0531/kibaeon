import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import type { BatteryEvent } from "@/lib/battery/protocol";
import { createDemoBatteryChannel, createSupabaseBatteryChannel, type BatteryChannel } from "./battery";
import type { LocalPresence } from "./types";

const local: LocalPresence = { playerId: "pa-000001", nickname: "가나", ready: false, round: 0 };
const claim: BatteryEvent = { type: "claim", playerId: "pa-000001", game: 1, kind: "floor", slotId: 0, spawnId: 1, word: "사과" };

/** supabase.channel() 이 돌려주는 채널의 필요한 부분만 흉내 */
const fakeSupabase = () => {
  const handlers: Record<string, (payload: unknown) => void> = {};
  let statusCb: (s: string) => void = () => {};
  let state: Record<string, unknown[]> = {};
  const channel = {
    on: vi.fn((type: string, filter: { event: string }, cb: (payload: unknown) => void) => {
      handlers[`${type}:${filter.event}`] = cb;
      return channel;
    }),
    subscribe: vi.fn((cb: (s: string) => void) => {
      statusCb = cb;
      return channel;
    }),
    presenceState: () => state,
    track: vi.fn(async () => "ok"),
    untrack: vi.fn(async () => "ok"),
    send: vi.fn(async () => "ok"),
  };
  const client = { channel: vi.fn(() => channel), removeChannel: vi.fn(async () => "ok") };
  return {
    client: client as unknown as SupabaseClient,
    raw: client,
    channel,
    handlers,
    status: (s: string) => statusCb(s),
    sync: (next: Record<string, unknown[]>) => {
      state = next;
      handlers["presence:sync"]({});
    },
  };
};

describe("배터리 채널 (Supabase)", () => {
  it("battery:{code} 채널, 이벤트 이름 battery 만 듣는다(대결 채널과 따로)", () => {
    const f = fakeSupabase();
    createSupabaseBatteryChannel(f.client, "K7P2QX", local, { now: () => 1, settleMs: 0 });
    expect(f.raw.channel).toHaveBeenCalledWith("battery:K7P2QX", {
      config: { presence: { key: local.playerId }, broadcast: { self: false, ack: false } },
    });
    expect(Object.keys(f.handlers).sort()).toEqual(["broadcast:battery", "presence:sync"]);
  });

  it("받은 이벤트는 검증해서 넘기고 이상한 값은 버린다", () => {
    const f = fakeSupabase();
    const room = createSupabaseBatteryChannel(f.client, "K7P2QX", local, { now: () => 1, settleMs: 0 });
    const seen: BatteryEvent[] = [];
    room.onEvent((e) => seen.push(e));
    f.handlers["broadcast:battery"]({ payload: claim });
    f.handlers["broadcast:battery"]({ payload: { type: "claim", playerId: "x-1234567", game: 1, kind: "floor", slotId: 0, spawnId: 1, word: "없는말말" } });
    expect(seen).toEqual([claim]);
  });

  it("연결 뒤 입장 시각을 정해 presence 를 track, 보낼 때는 이벤트 이름 battery", () => {
    const f = fakeSupabase();
    const room = createSupabaseBatteryChannel(f.client, "K7P2QX", local, { now: () => 5, settleMs: 0 });
    room.send(claim); // 연결 전에는 보내지 않는다
    expect(f.channel.send).not.toHaveBeenCalled();
    f.status("SUBSCRIBED");
    f.sync({ other: [{ playerId: "pb-000002", nickname: "다라", ready: false, round: 0, joinedAt: 9 }] });
    expect(f.channel.track).toHaveBeenLastCalledWith({ ...local, joinedAt: 10 });
    room.send(claim);
    expect(f.channel.send).toHaveBeenCalledWith({ type: "broadcast", event: "battery", payload: claim });
  });

  it("leave 하면 untrack 하고 채널을 지운다", async () => {
    const f = fakeSupabase();
    const room = createSupabaseBatteryChannel(f.client, "K7P2QX", local, { now: () => 1, settleMs: 0 });
    await room.leave();
    expect(f.channel.untrack).toHaveBeenCalled();
    expect(f.raw.removeChannel).toHaveBeenCalled();
  });
});

describe("배터리 채널: 없는 방 코드(allowCreate=false)", () => {
  it("Supabase: 빈 방이면 track 없이 not-found, 다른 접속자가 있으면 바로 입장", () => {
    vi.useFakeTimers();
    try {
      const empty = fakeSupabase();
      const statuses: string[] = [];
      createSupabaseBatteryChannel(empty.client, "ZZZZZZ", local, { now: () => 5, notFoundMs: 1000, allowCreate: false }).onStatus((s) => statuses.push(s));
      empty.status("SUBSCRIBED");
      empty.sync({});
      vi.advanceTimersByTime(1000);
      expect(statuses).toEqual(["not-found"]);
      expect(empty.channel.track).not.toHaveBeenCalled();

      const hosted = fakeSupabase();
      createSupabaseBatteryChannel(hosted.client, "K7P2QX", local, { now: () => 5, notFoundMs: 1000, allowCreate: false });
      hosted.status("SUBSCRIBED");
      hosted.sync({ other: [{ playerId: "pb-000002", nickname: "다라", ready: false, round: 0, joinedAt: 9 }] });
      expect(hosted.channel.track).toHaveBeenCalledWith({ ...local, joinedAt: 10 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("데모: 빈 방이면 not-found", async () => {
    const room = createDemoBatteryChannel("BATT09", local, { heartbeatMs: 20, timeoutMs: 80, settleMs: 5, notFoundMs: 40, allowCreate: false });
    const statuses: string[] = [];
    room.onStatus((s) => statuses.push(s));
    await vi.waitFor(() => expect(statuses).toEqual(["not-found"]));
    await room.leave();
  });
});

describe("배터리 채널 (데모, BroadcastChannel)", () => {
  const rooms: BatteryChannel[] = [];
  afterEach(async () => {
    await Promise.all(rooms.splice(0).map((r) => r.leave()));
  });
  const join = (code: string, me: LocalPresence) => {
    const room = createDemoBatteryChannel(code, me, { heartbeatMs: 20, timeoutMs: 80, settleMs: 5 });
    rooms.push(room);
    const seen: { members: PresenceMeta[][]; events: BatteryEvent[] } = { members: [], events: [] };
    room.onPresence((m) => seen.members.push(m));
    room.onEvent((e) => seen.events.push(e));
    return { room, seen };
  };

  it("같은 방 탭끼리 presence 와 이벤트를 주고받고, 먼저 온 사람이 입장 시각이 빠르다", async () => {
    const a = join("BATT01", local);
    await new Promise((r) => setTimeout(r, 15));
    const b = join("BATT01", { ...local, playerId: "pb-000002", nickname: "다라" });
    await vi.waitFor(() => {
      expect(b.seen.members.at(-1)?.map((m) => m.playerId).sort()).toEqual(["pa-000001", "pb-000002"]);
    });
    const members = b.seen.members.at(-1) ?? [];
    const ja = members.find((m) => m.playerId === "pa-000001")?.joinedAt ?? 0;
    const jb = members.find((m) => m.playerId === "pb-000002")?.joinedAt ?? 0;
    expect(ja).toBeLessThan(jb);
    a.room.send(claim);
    await vi.waitFor(() => expect(b.seen.events).toEqual([claim]));
    expect(a.seen.events).toEqual([]);
  });

  it("데모 채널 이름은 kibaeon:battery:{code}", async () => {
    const a = join("BATT03", local);
    const raw = new BroadcastChannel("kibaeon:battery:BATT03");
    raw.postMessage({ kind: "event", payload: claim });
    await vi.waitFor(() => expect(a.seen.events).toEqual([claim]));
    raw.close();
  });

  it("대결 데모 채널(kibaeon:room:)과 섞이지 않는다", async () => {
    const a = join("BATT02", local);
    const duel = new BroadcastChannel("kibaeon:room:BATT02");
    duel.postMessage({ kind: "event", event: "duel", payload: claim });
    await new Promise((r) => setTimeout(r, 30));
    duel.close();
    expect(a.seen.events).toEqual([]);
  });
});
