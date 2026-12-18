import { afterEach, describe, expect, it, vi } from "vitest";
import type { DuelEvent, PresenceMeta } from "@/lib/duel/protocol";
import { createDemoAdapter, pruneStale } from "./demo";
import type { RealtimeRoom } from "./types";

const meta = (playerId: string, joinedAt: number): PresenceMeta => ({ playerId, nickname: playerId, ready: false, joinedAt, round: 0 });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const rooms: RealtimeRoom[] = [];
afterEach(async () => {
  await Promise.all(rooms.splice(0).map((r) => r.leave()));
});

const join = (code: string, me: PresenceMeta, adapter = createDemoAdapter({ heartbeatMs: 20, timeoutMs: 80, settleMs: 5 })) => {
  const { playerId, nickname, ready, round } = me;
  const room = adapter.join(code, { playerId, nickname, ready, round });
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
    // 전체 테스트를 병렬로 돌리면 타이머가 늦을 수 있어 고정 대기 대신 조건을 기다린다
    await vi.waitFor(() => {
      expect(a.seen.members.at(-1)).toEqual(["pa", "pb"]);
      expect(b.seen.members.at(-1)).toEqual(["pa", "pb"]);
    });

    a.room.send({ type: "ready", playerId: "pa", round: 0, ready: true });
    await vi.waitFor(() => expect(b.seen.events).toEqual([{ type: "ready", playerId: "pa", round: 0, ready: true }]));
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
    a.room.updatePresence({ playerId: "pa", nickname: "pa", ready: true, round: 0 });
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

describe("보강: 입장 순서와 시계 차이", () => {
  it("시계가 느린 기기가 나중에 들어와도 먼저 있던 사람보다 뒤로 정렬된다", async () => {
    const order: string[][] = [];
    const a = join("SKEW01", meta("pa", 0), createDemoAdapter({ heartbeatMs: 20, timeoutMs: 200, settleMs: 5, now: () => 10_000 }));
    a.room.onPresence((m) => order.push([...m].sort((x, y) => x.joinedAt - y.joinedAt).map((x) => `${x.playerId}@${x.joinedAt}`)));
    await wait(40);
    // B 의 시계는 5초 느리다
    join("SKEW01", meta("pb", 0), createDemoAdapter({ heartbeatMs: 20, timeoutMs: 200, settleMs: 5, now: () => 5_000 }));
    await wait(250);
    expect(order.at(-1)).toEqual(["pa@10000", "pb@10001"]);
  });

  it("입장 시각을 정하기 전에는 나 자신도 목록에 넣지 않는다(잘못된 순서로 잠깐 보이지 않게)", async () => {
    const adapter = createDemoAdapter({ heartbeatMs: 20, timeoutMs: 200, settleMs: 50 });
    const room = adapter.join("SKEW02", { playerId: "pa", nickname: "pa", ready: false, round: 0 });
    rooms.push(room);
    const lists: string[][] = [];
    room.onPresence((m) => lists.push(m.map((x) => x.playerId)));
    await wait(10);
    expect(lists).toEqual([]);
    await wait(80);
    expect(lists.at(-1)).toEqual(["pa"]);
  });
});

describe("보강: heartbeat 끊김", () => {
  it("bye 없이 조용해진 연결은 timeout 뒤 목록에서 빠진다", async () => {
    const a = join("SILENT", meta("pa", 1));
    const raw = new BroadcastChannel("kibaeon:room:SILENT");
    raw.postMessage({ kind: "presence", meta: meta("ghost", 2) });
    await wait(30);
    expect(a.seen.members.at(-1)).toEqual(["ghost", "pa"]);
    raw.close();
    await wait(150); // timeoutMs 80
    expect(a.seen.members.at(-1)).toEqual(["pa"]);
  });

  it("떠난 뒤에는 메시지를 보내지도 받지도 않는다", async () => {
    const a = join("AFTER", meta("pa", 1));
    const b = join("AFTER", meta("pb", 2));
    await wait(60);
    await b.room.leave();
    b.room.send({ type: "rematch", playerId: "pb", round: 0 });
    a.room.send({ type: "rematch", playerId: "pa", round: 0 });
    await wait(30);
    expect(a.seen.events).toEqual([]);
    expect(b.seen.events).toEqual([]);
  });
});
