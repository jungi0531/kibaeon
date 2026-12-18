import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import type { TubeEvent } from "@/lib/tube/protocol";
import { createDemoTubeChannel, createSupabaseTubeChannel, type TubeChannel } from "./tube";
import type { LocalPresence } from "./types";

const local: LocalPresence = { playerId: "pa-000001", nickname: "가나", ready: false, round: 0 };
const claim: TubeEvent = { type: "claim", playerId: "pa-000001", game: 1, word: "사과" };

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

describe("튜브 채널 (Supabase)", () => {
  it("tube:{code} 채널, 이벤트 이름 tube 만 듣는다(대결 채널과 따로)", () => {
    const f = fakeSupabase();
    createSupabaseTubeChannel(f.client, "K7P2QX", local, { now: () => 1, settleMs: 0 });
    expect(f.raw.channel).toHaveBeenCalledWith("tube:K7P2QX", {
      config: { presence: { key: local.playerId }, broadcast: { self: false, ack: false } },
    });
    expect(Object.keys(f.handlers).sort()).toEqual(["broadcast:tube", "presence:sync"]);
  });

  it("받은 이벤트는 검증해서 넘기고 이상한 값은 버린다", () => {
    const f = fakeSupabase();
    const room = createSupabaseTubeChannel(f.client, "K7P2QX", local, { now: () => 1, settleMs: 0 });
    const seen: TubeEvent[] = [];
    room.onEvent((e) => seen.push(e));
    f.handlers["broadcast:tube"]({ payload: claim });
    f.handlers["broadcast:tube"]({ payload: { type: "claim", playerId: "x-1234567", game: 1, word: "없는말말" } });
    expect(seen).toEqual([claim]);
  });

  it("연결 뒤 입장 시각을 정해 presence 를 track, 보낼 때는 이벤트 이름 tube", () => {
    const f = fakeSupabase();
    const room = createSupabaseTubeChannel(f.client, "K7P2QX", local, { now: () => 5, settleMs: 0 });
    room.send(claim); // 연결 전에는 보내지 않는다
    expect(f.channel.send).not.toHaveBeenCalled();
    f.status("SUBSCRIBED");
    f.sync({ other: [{ playerId: "pb-000002", nickname: "다라", ready: false, round: 0, joinedAt: 9 }] });
    expect(f.channel.track).toHaveBeenLastCalledWith({ ...local, joinedAt: 10 });
    room.send(claim);
    expect(f.channel.send).toHaveBeenCalledWith({ type: "broadcast", event: "tube", payload: claim });
  });

  it("leave 하면 untrack 하고 채널을 지운다", async () => {
    const f = fakeSupabase();
    const room = createSupabaseTubeChannel(f.client, "K7P2QX", local, { now: () => 1, settleMs: 0 });
    await room.leave();
    expect(f.channel.untrack).toHaveBeenCalled();
    expect(f.raw.removeChannel).toHaveBeenCalled();
  });
});

describe("튜브 채널 (데모, BroadcastChannel)", () => {
  const rooms: TubeChannel[] = [];
  afterEach(async () => {
    await Promise.all(rooms.splice(0).map((r) => r.leave()));
  });
  const join = (code: string, me: LocalPresence) => {
    const room = createDemoTubeChannel(code, me, { heartbeatMs: 20, timeoutMs: 80, settleMs: 5 });
    rooms.push(room);
    const seen: { members: PresenceMeta[][]; events: TubeEvent[] } = { members: [], events: [] };
    room.onPresence((m) => seen.members.push(m));
    room.onEvent((e) => seen.events.push(e));
    return { room, seen };
  };

  it("같은 방 탭끼리 presence 와 이벤트를 주고받고, 먼저 온 사람이 입장 시각이 빠르다", async () => {
    const a = join("TUBE01", local);
    await new Promise((r) => setTimeout(r, 15));
    const b = join("TUBE01", { ...local, playerId: "pb-000002", nickname: "다라" });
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

  it("대결 데모 채널(kibaeon:room:)과 섞이지 않는다", async () => {
    const a = join("TUBE02", local);
    const duel = new BroadcastChannel("kibaeon:room:TUBE02");
    duel.postMessage({ kind: "event", event: "duel", payload: claim });
    await new Promise((r) => setTimeout(r, 30));
    duel.close();
    expect(a.seen.events).toEqual([]);
  });
});
