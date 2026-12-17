import { afterEach, describe, expect, it } from "vitest";
import type { DuelEvent, PresenceMeta } from "@/lib/duel/protocol";
import { createDemoAdapter, pruneStale } from "./demo";
import type { RealtimeRoom } from "./types";

const meta = (playerId: string, joinedAt: number): PresenceMeta => ({ playerId, nickname: playerId, ready: false, joinedAt, round: 0 });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const rooms: RealtimeRoom[] = [];
afterEach(async () => {
  await Promise.all(rooms.splice(0).map((r) => r.leave()));
});

const join = (code: string, me: PresenceMeta, adapter = createDemoAdapter({ heartbeatMs: 20, timeoutMs: 80 })) => {
  const room = adapter.join(code, me);
  rooms.push(room);
  const seen: { members: string[][]; events: DuelEvent[] } = { members: [], events: [] };
  room.onPresence((m) => seen.members.push(m.map((x) => x.playerId).sort()));
  room.onEvent((e) => seen.events.push(e));
  return { room, seen };
};

describe("데모 어댑터 (BroadcastChannel)", () => {
  it("두 연결이 서로를 presence 로 보고 이벤트를 주고받는다", async () => {
    const a = join("DEMO01", meta("pa", 1));
    const b = join("DEMO01", meta("pb", 2));
    await wait(60);
    expect(a.seen.members.at(-1)).toEqual(["pa", "pb"]);
    expect(b.seen.members.at(-1)).toEqual(["pa", "pb"]);

    a.room.send({ type: "ready", playerId: "pa", round: 0, ready: true });
    await wait(20);
    expect(b.seen.events).toEqual([{ type: "ready", playerId: "pa", round: 0, ready: true }]);
    expect(a.seen.events).toEqual([]); // 내가 보낸 건 나에게 오지 않음
  });

  it("다른 방과는 섞이지 않는다", async () => {
    const a = join("DEMO02", meta("pa", 1));
    join("DEMO03", meta("pb", 2));
    await wait(60);
    expect(a.seen.members.at(-1)).toEqual(["pa"]);
  });

  it("leave 하면 상대 목록에서 바로 빠진다", async () => {
    const a = join("DEMO04", meta("pa", 1));
    const b = join("DEMO04", meta("pb", 2));
    await wait(60);
    await b.room.leave();
    await wait(20);
    expect(a.seen.members.at(-1)).toEqual(["pa"]);
  });

  it("presence 갱신이 전달된다", async () => {
    const a = join("DEMO05", meta("pa", 1));
    let latest: PresenceMeta[] = [];
    const b = join("DEMO05", meta("pb", 2));
    b.room.onPresence((m) => (latest = m));
    await wait(40);
    a.room.updatePresence({ ...meta("pa", 1), ready: true });
    await wait(20);
    expect(latest.find((m) => m.playerId === "pa")?.ready).toBe(true);
  });

  it("잘못된 이벤트는 버린다", async () => {
    const a = join("DEMO06", meta("pa", 1));
    join("DEMO06", meta("pb", 2));
    const raw = new BroadcastChannel("kibaeon:room:DEMO06");
    raw.postMessage({ kind: "event", event: "duel", payload: { type: "finish", playerId: "pb", round: 0, wpm: -1 } });
    await wait(30);
    raw.close();
    expect(a.seen.events).toEqual([]);
  });
});

describe("pruneStale (heartbeat 끊김 = 이탈)", () => {
  it("timeout 이상 소식 없는 사람은 뺀다", () => {
    const seen = new Map([
      ["a", { meta: meta("a", 1), lastSeen: 1000 }],
      ["b", { meta: meta("b", 2), lastSeen: 3500 }],
    ]);
    expect([...pruneStale(seen, 4000, 3000).keys()]).toEqual(["b"]);
    expect([...pruneStale(seen, 3999, 3000).keys()]).toEqual(["a", "b"]);
  });
});
