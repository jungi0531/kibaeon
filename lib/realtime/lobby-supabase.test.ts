import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOBBY_STALE_MS, type LobbyEntry } from "@/lib/lobby/listing";
import { createSupabaseAdapter } from "./supabase";

/** supabase.channel() 이 돌려주는 채널의 필요한 부분만 흉내 (lobby 채널용) */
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
    status: (s: string) => statusCb(s),
    sync: (next: Record<string, unknown[]>) => {
      state = next;
      handlers["presence:sync"]({});
    },
  };
};

const NOW = 500_000;
const entry = (over: Partial<LobbyEntry> = {}): LobbyEntry => ({
  code: "K7P2QX",
  hostNickname: "가나",
  character: "mieum",
  players: 1,
  phase: "waiting",
  updatedAt: NOW,
  ...over,
});
const adapter = (f: ReturnType<typeof fakeSupabase>, idleMs = 1000) =>
  createSupabaseAdapter(f.client, { now: () => NOW, lobbyKey: () => "lobby-key-1", lobbyIdleMs: idleMs });

afterEach(() => {
  vi.useRealTimers();
});

describe("Supabase 로비 채널", () => {
  it("lobby 채널에 presence 로 붙고, sync 마다 검증·정리된 방 목록을 준다", () => {
    const f = fakeSupabase();
    const lobby = adapter(f).lobby();
    expect(f.raw.channel).toHaveBeenCalledWith("lobby", { config: { presence: { key: "lobby-key-1" } } });
    const seen: LobbyEntry[][] = [];
    lobby.onEntries((list) => seen.push(list));
    f.status("SUBSCRIBED");
    f.sync({ a: [{ ...entry(), presence_ref: "r" }], b: [{ junk: 1 }], c: [entry({ code: "AAAAAA", updatedAt: 0 })] });
    expect(seen.at(-1)).toEqual([entry()]);
  });

  it("구경만 하면 track 하지 않는다", () => {
    const f = fakeSupabase();
    adapter(f).lobby();
    f.status("SUBSCRIBED");
    expect(f.channel.track).not.toHaveBeenCalled();
    expect(f.channel.untrack).not.toHaveBeenCalled();
  });

  it("advertise 는 연결 뒤에 track, null 이면 untrack, 재연결하면 다시 track", () => {
    const f = fakeSupabase();
    const lobby = adapter(f).lobby();
    lobby.advertise(entry());
    expect(f.channel.track).not.toHaveBeenCalled(); // 연결 전엔 보관만
    f.status("SUBSCRIBED");
    expect(f.channel.track).toHaveBeenLastCalledWith(entry());
    lobby.advertise(entry({ players: 2 }));
    expect(f.channel.track).toHaveBeenLastCalledWith(entry({ players: 2 }));
    f.status("CHANNEL_ERROR");
    f.status("SUBSCRIBED");
    expect(f.channel.track).toHaveBeenCalledTimes(3);
    lobby.advertise(null);
    expect(f.channel.untrack).toHaveBeenCalledTimes(1);
  });

  it("같은 탭의 여러 사용처는 채널 하나를 나눠 쓰고, 늦게 붙어도 최신 목록을 바로 받는다", () => {
    const f = fakeSupabase();
    const a = adapter(f);
    const first = a.lobby();
    f.status("SUBSCRIBED");
    f.sync({ x: [entry()] });
    const second = a.lobby();
    expect(f.raw.channel).toHaveBeenCalledTimes(1);
    const seen: LobbyEntry[][] = [];
    second.onEntries((l) => seen.push(l));
    expect(seen).toEqual([[entry()]]);
    void first.leave();
  });

  it("마지막 사용처가 떠나면 untrack 하고, 잠시 뒤 채널을 지운다", async () => {
    vi.useFakeTimers();
    const f = fakeSupabase();
    const lobby = adapter(f, 1000).lobby();
    f.status("SUBSCRIBED");
    lobby.advertise(entry());
    const seen: LobbyEntry[][] = [];
    lobby.onEntries((l) => seen.push(l));
    await lobby.leave();
    expect(f.channel.untrack).toHaveBeenCalled();
    f.sync({ x: [entry()] });
    expect(seen).toEqual([]); // 떠난 뒤엔 받지 않음
    expect(f.raw.removeChannel).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.raw.removeChannel).toHaveBeenCalledWith(f.channel);
  });

  it("페이지 이동처럼 떠나자마자 다시 붙으면 채널을 지우지 않고 다시 쓴다", async () => {
    vi.useFakeTimers();
    const f = fakeSupabase();
    const a = adapter(f, 1000);
    const viewer = a.lobby();
    f.status("SUBSCRIBED");
    await viewer.leave();
    const host = a.lobby();
    host.advertise(entry());
    expect(f.channel.track).toHaveBeenLastCalledWith(entry()); // 이미 연결된 채널
    await vi.advanceTimersByTimeAsync(5000);
    expect(f.raw.removeChannel).not.toHaveBeenCalled();
    expect(f.raw.channel).toHaveBeenCalledTimes(1);
  });

  it("sync 가 더 오지 않아도 주기적으로 다시 걸러 오래된(유령) 방을 목록에서 뺀다", () => {
    vi.useFakeTimers();
    let now = NOW;
    const f = fakeSupabase();
    const lobby = createSupabaseAdapter(f.client, { now: () => now, lobbyKey: () => "k", lobbyIdleMs: 1000, lobbyPruneMs: 1000 }).lobby();
    const seen: LobbyEntry[][] = [];
    lobby.onEntries((l) => seen.push(l));
    f.status("SUBSCRIBED");
    f.sync({ ghost: [entry({ code: "AAAAAA", updatedAt: NOW })], live: [entry({ code: "BBBBBB", updatedAt: NOW + 30_000 })] });
    expect(seen.at(-1)?.map((e) => e.code)).toEqual(["BBBBBB", "AAAAAA"]);
    const emitted = seen.length;
    now = NOW + 1000;
    vi.advanceTimersByTime(1000);
    expect(seen).toHaveLength(emitted); // 바뀐 게 없으면 다시 알리지 않는다
    now = NOW + LOBBY_STALE_MS;
    vi.advanceTimersByTime(1000);
    expect(seen.at(-1)?.map((e) => e.code)).toEqual(["BBBBBB"]);
    void lobby.leave();
  });

  it("채널을 지우면 prune 타이머도 멈춘다", async () => {
    vi.useFakeTimers();
    const f = fakeSupabase();
    const lobby = createSupabaseAdapter(f.client, { now: () => NOW, lobbyKey: () => "k", lobbyIdleMs: 10, lobbyPruneMs: 100 }).lobby();
    f.status("SUBSCRIBED");
    await lobby.leave();
    await vi.advanceTimersByTimeAsync(10);
    expect(f.raw.removeChannel).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("늦게 구독해도 캐시된 목록을 지금 시각으로 다시 걸러 준다(이미 오래된 방은 빠진다)", () => {
    let now = NOW;
    const f = fakeSupabase();
    const a = createSupabaseAdapter(f.client, { now: () => now, lobbyKey: () => "k", lobbyIdleMs: 1000 });
    const first = a.lobby();
    f.status("SUBSCRIBED");
    f.sync({ ghost: [entry({ code: "AAAAAA", updatedAt: NOW })], live: [entry({ code: "BBBBBB", updatedAt: NOW + LOBBY_STALE_MS })] });
    now = NOW + LOBBY_STALE_MS;
    const seen: LobbyEntry[][] = [];
    a.lobby().onEntries((l) => seen.push(l));
    expect(seen).toEqual([[entry({ code: "BBBBBB", updatedAt: NOW + LOBBY_STALE_MS })]]);
    void first.leave();
  });

  it("탭을 닫으면(pagehide) 알리던 방을 바로 untrack 한다. dispose 뒤엔 리스너가 없다", async () => {
    vi.useFakeTimers();
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    try {
      const f = fakeSupabase();
      const lobby = adapter(f, 10).lobby();
      f.status("SUBSCRIBED");
      target.dispatchEvent(new Event("pagehide"));
      expect(f.channel.untrack).not.toHaveBeenCalled(); // 알리던 방이 없으면 아무것도 안 함
      lobby.advertise(entry());
      target.dispatchEvent(new Event("pagehide"));
      expect(f.channel.untrack).toHaveBeenCalledTimes(1);
      await lobby.leave();
      await vi.advanceTimersByTimeAsync(10);
      expect(f.raw.removeChannel).toHaveBeenCalled();
      const before = f.channel.untrack.mock.calls.length;
      target.dispatchEvent(new Event("pagehide"));
      expect(f.channel.untrack.mock.calls.length).toBe(before);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("연결 전에 advertise(null) 로 내리면 연결된 뒤에도 track 하지 않는다", () => {
    const f = fakeSupabase();
    const lobby = adapter(f).lobby();
    lobby.advertise(entry());
    lobby.advertise(null);
    f.status("SUBSCRIBED");
    expect(f.channel.track).not.toHaveBeenCalled();
    expect(f.channel.untrack).not.toHaveBeenCalled();
  });

  it("채널을 지우는 중에 다시 붙으면 지운 뒤 새 채널을 만든다", async () => {
    vi.useFakeTimers();
    const f = fakeSupabase();
    const a = adapter(f, 10);
    const first = a.lobby();
    await first.leave();
    await vi.advanceTimersByTimeAsync(10);
    a.lobby();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.raw.removeChannel).toHaveBeenCalledTimes(1);
    expect(f.raw.channel).toHaveBeenCalledTimes(2);
  });
});
