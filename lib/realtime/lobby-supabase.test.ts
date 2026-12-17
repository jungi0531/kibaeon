import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LobbyEntry } from "@/lib/lobby/listing";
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
