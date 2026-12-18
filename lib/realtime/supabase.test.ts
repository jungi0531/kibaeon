import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { DuelEvent, PresenceMeta } from "@/lib/duel/protocol";
import { createSupabaseAdapter } from "./supabase";
import type { LocalPresence } from "./types";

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
  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(async () => "ok"),
  };
  return {
    client: client as unknown as SupabaseClient,
    raw: client,
    channel,
    status: (s: string) => statusCb(s),
    sync: (next: Record<string, unknown[]>) => {
      state = next;
      handlers["presence:sync"]({});
    },
    broadcast: (payload: unknown) => handlers["broadcast:duel"]({ payload }),
  };
};

const local: LocalPresence = { playerId: "pa-000001", nickname: "가나", ready: false, round: 0 };
const me: PresenceMeta = { ...local, joinedAt: 1 };

describe("Supabase 어댑터", () => {
  it("room:{code} 채널에 playerId 를 presence key 로 붙는다", () => {
    const f = fakeSupabase();
    createSupabaseAdapter(f.client, { now: () => 1, settleMs: 0 }).join("K7P2QX", local);
    expect(f.raw.channel).toHaveBeenCalledWith("room:K7P2QX", {
      config: { presence: { key: me.playerId }, broadcast: { self: false, ack: false } },
    });
  });

  it("SUBSCRIBED 가 되면 presence 를 track, 재연결 때도 다시 track", () => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client, { now: () => 1, settleMs: 0 }).join("K7P2QX", local);
    const statuses: string[] = [];
    room.onStatus((s) => statuses.push(s));
    room.updatePresence({ ...local, ready: true }); // 연결 전 갱신은 보관만
    expect(f.channel.track).not.toHaveBeenCalled();
    f.status("SUBSCRIBED");
    f.sync({}); // 첫 presence 상태를 받은 뒤 입장 시각을 정하고 track
    expect(f.channel.track).toHaveBeenLastCalledWith({ ...me, ready: true });
    f.status("CHANNEL_ERROR");
    f.status("SUBSCRIBED");
    expect(f.channel.track).toHaveBeenCalledTimes(2);
    expect(f.channel.track).toHaveBeenLastCalledWith({ ...me, ready: true }); // 재연결해도 같은 입장 시각
    expect(statuses).toEqual(["connected", "reconnecting", "connected"]);
  });

  it("presence sync → 검증된 접속자 목록", () => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client, { now: () => 1, settleMs: 0 }).join("K7P2QX", local);
    const seen: PresenceMeta[][] = [];
    room.onPresence((m) => seen.push(m));
    f.sync({
      [me.playerId]: [{ ...me, presence_ref: "r1" }],
      bad: [{ playerId: "x" }],
    });
    expect(seen.at(-1)).toEqual([me]);
  });

  it("broadcast 수신은 검증 후 전달, 송신은 duel 이벤트로", () => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client, { now: () => 1, settleMs: 0 }).join("K7P2QX", local);
    const events: DuelEvent[] = [];
    room.onEvent((e) => events.push(e));
    f.broadcast({ type: "rematch", playerId: "pb", round: 0 });
    f.broadcast({ type: "finish", playerId: "pb", round: 0, wpm: "fast" });
    expect(events).toEqual([{ type: "rematch", playerId: "pb", round: 0 }]);

    const event: DuelEvent = { type: "ready", playerId: me.playerId, round: 0, ready: true };
    room.send(event); // 연결 전엔 보내지 않음
    expect(f.channel.send).not.toHaveBeenCalled();
    f.status("SUBSCRIBED");
    f.sync({});
    room.send(event);
    expect(f.channel.send).toHaveBeenCalledWith({ type: "broadcast", event: "duel", payload: event });
  });

  it("먼저 있던 사람보다 뒤로 입장 시각을 정한다(내 시계가 느려도)", () => {
    const f = fakeSupabase();
    createSupabaseAdapter(f.client, { now: () => 1000, settleMs: 0 }).join("K7P2QX", local);
    f.status("SUBSCRIBED");
    expect(f.channel.track).not.toHaveBeenCalled();
    f.sync({ other: [{ playerId: "pb-000002", nickname: "다라", ready: false, joinedAt: 5000, round: 0 }] });
    expect(f.channel.track).toHaveBeenCalledWith({ ...local, joinedAt: 5001 });
  });

  it("presence 상태가 오지 않아도 settleMs 뒤에는 입장한다", () => {
    vi.useFakeTimers();
    try {
      const f = fakeSupabase();
      createSupabaseAdapter(f.client, { now: () => 7, settleMs: 1000 }).join("K7P2QX", local);
      f.status("SUBSCRIBED");
      vi.advanceTimersByTime(999);
      expect(f.channel.track).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(f.channel.track).toHaveBeenCalledWith({ ...local, joinedAt: 7 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("탭을 닫으면(pagehide) 입장해 있던 presence 를 바로 untrack 한다", async () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    try {
      const f = fakeSupabase();
      const room = createSupabaseAdapter(f.client, { now: () => 1, settleMs: 0 }).join("K7P2QX", local);
      target.dispatchEvent(new Event("pagehide"));
      expect(f.channel.untrack).not.toHaveBeenCalled(); // 입장 전
      f.status("SUBSCRIBED");
      f.sync({});
      target.dispatchEvent(new Event("pagehide"));
      expect(f.channel.untrack).toHaveBeenCalledTimes(1);
      await room.leave();
      const before = f.channel.untrack.mock.calls.length;
      target.dispatchEvent(new Event("pagehide")); // 떠난 뒤에는 리스너가 없다
      expect(f.channel.untrack.mock.calls.length).toBe(before);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("leave 는 untrack 후 채널 제거", async () => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client, { now: () => 1, settleMs: 0 }).join("K7P2QX", local);
    f.status("SUBSCRIBED");
    await room.leave();
    expect(f.channel.untrack).toHaveBeenCalled();
    expect(f.raw.removeChannel).toHaveBeenCalledWith(f.channel);
  });
});

describe("Supabase 어댑터: 없는 방 코드(allowCreate=false)", () => {
  const host = { playerId: "pb-000002", nickname: "다라", ready: false, joinedAt: 5000, round: 0 };
  const setup = (allowCreate: boolean) => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client, { now: () => 1000, settleMs: 1500, notFoundMs: 1500 }).join("ZZZZZZ", local, { allowCreate });
    const statuses: string[] = [];
    room.onStatus((s) => statuses.push(s));
    return { f, room, statuses };
  };

  it("빈 방이면 track 하지 않고 기다린 뒤 not-found, 채널을 닫는다", async () => {
    vi.useFakeTimers();
    try {
      const { f, statuses } = setup(false);
      f.status("SUBSCRIBED");
      f.sync({});
      await vi.advanceTimersByTimeAsync(1499);
      expect(statuses).toEqual([]); // 기다리는 동안엔 연결됐다고 하지 않는다
      await vi.advanceTimersByTimeAsync(1);
      expect(statuses).toEqual(["not-found"]);
      expect(f.channel.track).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(f.raw.removeChannel).toHaveBeenCalledWith(f.channel));
    } finally {
      vi.useRealTimers();
    }
  });

  it("방장이 이미 있으면 첫 presence 상태에서 바로 입장(지연 없음)", () => {
    vi.useFakeTimers();
    try {
      const { f, statuses } = setup(false);
      f.status("SUBSCRIBED");
      f.sync({ host: [host] });
      expect(f.channel.track).toHaveBeenCalledWith({ ...local, joinedAt: 5001 });
      expect(statuses).toEqual(["connected"]);
      vi.advanceTimersByTime(5000);
      expect(statuses).toEqual(["connected"]);
      expect(f.raw.removeChannel).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("기다리는 사이 방장이 들어오면(방장 새로고침) 그때 입장한다", () => {
    vi.useFakeTimers();
    try {
      const { f, statuses } = setup(false);
      f.status("SUBSCRIBED");
      f.sync({});
      vi.advanceTimersByTime(1000);
      expect(f.channel.track).not.toHaveBeenCalled();
      f.sync({ host: [host] });
      expect(f.channel.track).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(5000);
      expect(statuses).toEqual(["connected"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("나만 보이는 presence(내 예전 연결)는 다른 접속자로 치지 않는다", async () => {
    vi.useFakeTimers();
    try {
      const { f, statuses } = setup(false);
      f.status("SUBSCRIBED");
      f.sync({ me: [{ ...local, joinedAt: 3 }] });
      await vi.advanceTimersByTimeAsync(1500);
      expect(statuses).toEqual(["not-found"]);
      expect(f.channel.track).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("한 번 입장한 뒤 끊겼다 다시 붙으면 혼자 남았어도 다시 track(없는 방으로 보지 않음)", async () => {
    vi.useFakeTimers();
    try {
      const { f, statuses } = setup(false);
      f.status("SUBSCRIBED");
      f.sync({ host: [host] });
      f.status("CHANNEL_ERROR");
      f.status("SUBSCRIBED");
      f.sync({});
      await vi.advanceTimersByTimeAsync(5000);
      expect(f.channel.track).toHaveBeenCalledTimes(2);
      expect(statuses).toEqual(["connected", "reconnecting", "connected"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("allowCreate=true(방 만들기·방장 새로고침)면 빈 방이어도 바로 입장", () => {
    const { f, statuses } = setup(true);
    f.status("SUBSCRIBED");
    f.sync({});
    expect(f.channel.track).toHaveBeenCalledWith({ ...local, joinedAt: 1000 });
    expect(statuses).toEqual(["connected"]);
  });

  it("allowCreate 를 주지 않으면 기본은 true(기존 호출 호환)", () => {
    const f = fakeSupabase();
    createSupabaseAdapter(f.client, { now: () => 7, settleMs: 0 }).join("K7P2QX", local);
    f.status("SUBSCRIBED");
    f.sync({});
    expect(f.channel.track).toHaveBeenCalledWith({ ...local, joinedAt: 7 });
  });
});
