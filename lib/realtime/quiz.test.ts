import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createDemoQuizChannel, createSupabaseQuizChannel } from "./quiz";
import type { QuizEvent } from "@/lib/quiz/protocol";

describe("데모 퀴즈 채널 (BroadcastChannel)", () => {
  it("두 참가자가 같은 코드로 입장해 서로의 presence와 이벤트를 주고받는다", async () => {
    const code = "QZ" + Math.random().toString(36).slice(2, 6).toUpperCase();
    const a = createDemoQuizChannel(code, { playerId: "a", nickname: "준기", ready: false, round: 0, character: "mieum" }, { settleMs: 10 });
    const b = createDemoQuizChannel(code, { playerId: "b", nickname: "민수", ready: false, round: 0, character: "ieung" }, { settleMs: 10 });

    const seenA: string[][] = [];
    const eventsB: QuizEvent[] = [];
    a.onPresence((m) => seenA.push(m.map((x) => x.playerId).sort()));
    b.onEvent((e) => eventsB.push(e));

    await new Promise((r) => setTimeout(r, 60));
    a.send({ type: "sync", playerId: "a" });
    await new Promise((r) => setTimeout(r, 30));

    expect(seenA.some((ids) => ids.join(",") === "a,b")).toBe(true);
    expect(eventsB).toEqual([{ type: "sync", playerId: "a" }]);

    await Promise.all([a.leave(), b.leave()]);
  });
});

const fakeSupabase = () => {
  const handlers: Record<string, (payload: unknown) => void> = {};
  let statusCb: (s: string) => void = () => {};
  const channel = {
    on: vi.fn((type: string, filter: { event: string }, cb: (payload: unknown) => void) => {
      handlers[type + ":" + filter.event] = cb;
      return channel;
    }),
    subscribe: vi.fn((cb: (s: string) => void) => {
      statusCb = cb;
      return channel;
    }),
    presenceState: () => ({}),
    track: vi.fn(async () => "ok"),
    untrack: vi.fn(async () => "ok"),
    send: vi.fn(async () => "ok"),
  };
  const client = { channel: vi.fn(() => channel), removeChannel: vi.fn(async () => "ok") };
  return {
    client: client as unknown as SupabaseClient,
    removeChannel: client.removeChannel,
    channel,
    status: (s: string) => statusCb(s),
    broadcast: (payload: unknown) => handlers["broadcast:quiz"]({ payload }),
  };
};

describe("Supabase 퀴즈 채널", () => {
  const me = { playerId: "a", nickname: "준기", ready: false, round: 0, character: "mieum" as const };

  it("구독 전 send 는 버리고, 구독·재구독 때마다 connected 를 알린다(훅이 그때 sync 를 보낸다)", () => {
    const f = fakeSupabase();
    const ch = createSupabaseQuizChannel(f.client, "AB12CD", me, { now: () => 1, settleMs: 0 });
    const statuses: string[] = [];
    ch.onStatus((s) => statuses.push(s));
    ch.send({ type: "sync", playerId: "a" });
    expect(f.channel.send).not.toHaveBeenCalled();
    f.status("SUBSCRIBED");
    ch.send({ type: "sync", playerId: "a" });
    expect(f.channel.send).toHaveBeenCalledTimes(1);
    f.status("CHANNEL_ERROR");
    ch.send({ type: "sync", playerId: "a" });
    expect(f.channel.send).toHaveBeenCalledTimes(1);
    f.status("SUBSCRIBED");
    expect(statuses).toEqual(["connected", "reconnecting", "connected"]);
  });

  it("없는 방 코드(allowCreate=false)로 빈 방이면 track 없이 not-found 후 채널을 닫는다", async () => {
    vi.useFakeTimers();
    try {
      const f = fakeSupabase();
      const ch = createSupabaseQuizChannel(f.client, "ZZZZZZ", me, { now: () => 1, notFoundMs: 1000, allowCreate: false });
      const statuses: string[] = [];
      ch.onStatus((s) => statuses.push(s));
      f.status("SUBSCRIBED");
      await vi.advanceTimersByTimeAsync(1000);
      expect(statuses).toEqual(["not-found"]);
      expect(f.channel.track).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(f.removeChannel).toHaveBeenCalled());
      ch.send({ type: "sync", playerId: "a" }); // 닫힌 뒤엔 보내지 않는다
      expect(f.channel.send).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("데모: 빈 방이면 not-found", async () => {
    const ch = createDemoQuizChannel("QZNONE", me, { settleMs: 5, notFoundMs: 40, allowCreate: false });
    const statuses: string[] = [];
    ch.onStatus((s) => statuses.push(s));
    await vi.waitFor(() => expect(statuses).toEqual(["not-found"]));
    await ch.leave();
  });

  it("settings 이벤트를 받아 넘기고, 잘못된 문제 수는 버린다", () => {
    const f = fakeSupabase();
    const ch = createSupabaseQuizChannel(f.client, "AB12CD", me, { now: () => 1, settleMs: 0 });
    const got: QuizEvent[] = [];
    ch.onEvent((e) => got.push(e));
    f.broadcast({ type: "settings", playerId: "h", count: 30 });
    f.broadcast({ type: "settings", playerId: "h", count: 7 });
    expect(got).toEqual([{ type: "settings", playerId: "h", count: 30 }]);
  });
});
