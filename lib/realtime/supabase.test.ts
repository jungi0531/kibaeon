import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { DuelEvent, PresenceMeta } from "@/lib/duel/protocol";
import { createSupabaseAdapter } from "./supabase";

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

const me: PresenceMeta = { playerId: "pa-000001", nickname: "가나", ready: false, joinedAt: 1, round: 0 };

describe("Supabase 어댑터", () => {
  it("room:{code} 채널에 playerId 를 presence key 로 붙는다", () => {
    const f = fakeSupabase();
    createSupabaseAdapter(f.client).join("K7P2QX", me);
    expect(f.raw.channel).toHaveBeenCalledWith("room:K7P2QX", {
      config: { presence: { key: me.playerId }, broadcast: { self: false, ack: false } },
    });
  });

  it("SUBSCRIBED 가 되면 presence 를 track, 재연결 때도 다시 track", () => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client).join("K7P2QX", me);
    const statuses: string[] = [];
    room.onStatus((s) => statuses.push(s));
    room.updatePresence({ ...me, ready: true }); // 연결 전 갱신은 보관만
    expect(f.channel.track).not.toHaveBeenCalled();
    f.status("SUBSCRIBED");
    expect(f.channel.track).toHaveBeenLastCalledWith({ ...me, ready: true });
    f.status("CHANNEL_ERROR");
    f.status("SUBSCRIBED");
    expect(f.channel.track).toHaveBeenCalledTimes(2);
    expect(statuses).toEqual(["connected", "reconnecting", "connected"]);
  });

  it("presence sync → 검증된 접속자 목록", () => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client).join("K7P2QX", me);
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
    const room = createSupabaseAdapter(f.client).join("K7P2QX", me);
    const events: DuelEvent[] = [];
    room.onEvent((e) => events.push(e));
    f.broadcast({ type: "rematch", playerId: "pb", round: 0 });
    f.broadcast({ type: "finish", playerId: "pb", round: 0, wpm: "fast" });
    expect(events).toEqual([{ type: "rematch", playerId: "pb", round: 0 }]);

    const event: DuelEvent = { type: "ready", playerId: me.playerId, round: 0, ready: true };
    room.send(event); // 연결 전엔 보내지 않음
    expect(f.channel.send).not.toHaveBeenCalled();
    f.status("SUBSCRIBED");
    room.send(event);
    expect(f.channel.send).toHaveBeenCalledWith({ type: "broadcast", event: "duel", payload: event });
  });

  it("leave 는 untrack 후 채널 제거", async () => {
    const f = fakeSupabase();
    const room = createSupabaseAdapter(f.client).join("K7P2QX", me);
    f.status("SUBSCRIBED");
    await room.leave();
    expect(f.channel.untrack).toHaveBeenCalled();
    expect(f.raw.removeChannel).toHaveBeenCalledWith(f.channel);
  });
});
