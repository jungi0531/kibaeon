import { describe, expect, it } from "vitest";
import { FULL_BATTERY, applyClaim, createBatteryGame, type BatteryGame } from "./engine";
import { BATTERY_BROADCAST_EVENT, batteryChannelName, parseBatteryEvent, parseBatteryGame, type BatteryEvent } from "./protocol";

const A = "aaaa-0001";
const B = "bbbb-0002";
const START = 100_000;
const make = (): BatteryGame =>
  createBatteryGame({
    game: 1,
    hostId: A,
    startAt: START,
    roster: [
      { playerId: A, nickname: "철수", character: "mieum" },
      { playerId: B, nickname: "영희", character: "ieung" },
    ],
    rng: () => 0,
  });

/** 네트워크를 한 번 거친 값(JSON) */
const wire = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

describe("채널 이름", () => {
  it("battery:{code}, 이벤트 이름 battery", () => {
    expect(batteryChannelName("K7P2QX")).toBe("battery:K7P2QX");
    expect(BATTERY_BROADCAST_EVENT).toBe("battery");
  });
});

describe("판 상태 검증(parseBatteryGame)", () => {
  it("엔진이 만든 상태는 왕복해도 같다(줍기 뒤 빈 슬롯·최근 기록 포함)", () => {
    const g = make();
    expect(parseBatteryGame(wire(g))).toEqual(g);
    const r = applyClaim(g, { playerId: B, kind: "floor", slotId: 1, spawnId: 2, word: g.slots[1].word ?? "" }, START + 10, () => 0);
    if (!r.ok) throw new Error("claim");
    expect(parseBatteryGame(wire(r.game))).toEqual(r.game);
  });

  it("맵(mapId): 있으면 그대로, 없으면(예전 판) desk, 모르는 값도 desk", () => {
    const g = make();
    expect(parseBatteryGame(wire({ ...g, mapId: "picnic" }))?.mapId).toBe("picnic");
    const { mapId: _drop, ...old } = g;
    void _drop;
    expect(parseBatteryGame(wire(old))?.mapId).toBe("desk");
    expect(parseBatteryGame(wire({ ...g, mapId: "castle" }))?.mapId).toBe("desk");
    expect(parseBatteryGame(wire({ ...g, mapId: 7 }))?.mapId).toBe("desk");
  });

  it("칸 수 범위·인원·단어 목록 밖·중복 단어는 거절", () => {
    const g = make();
    expect(parseBatteryGame({ ...g, players: g.players.map((p) => ({ ...p, battery: FULL_BATTERY })) })).not.toBeNull();
    expect(parseBatteryGame({ ...g, players: g.players.map((p) => ({ ...p, battery: FULL_BATTERY + 1 })) })).toBeNull();
    expect(parseBatteryGame({ ...g, players: g.players.map((p) => ({ ...p, battery: -1 })) })).toBeNull();
    expect(parseBatteryGame({ ...g, players: g.players.slice(0, 1) })).toBeNull();
    expect(parseBatteryGame({ ...g, players: g.players.map((p, i) => (i === 0 ? { ...p, attackWord: "없는말말" } : p)) })).toBeNull();
    expect(parseBatteryGame({ ...g, slots: [{ ...g.slots[0], word: g.players[0].attackWord }, g.slots[1]] })).toBeNull();
  });

  it("바닥 슬롯: 정확히 2개(0·1), 단어와 종류가 함께 비거나 차 있고, 급속은 최대 1개", () => {
    const g = make();
    expect(parseBatteryGame({ ...g, slots: [g.slots[0]] })).toBeNull();
    expect(parseBatteryGame({ ...g, slots: [g.slots[1], g.slots[0]] })).toBeNull();
    expect(parseBatteryGame({ ...g, slots: [{ ...g.slots[0], kind: "huge" }, g.slots[1]] })).toBeNull();
    expect(parseBatteryGame({ ...g, slots: [{ ...g.slots[0], word: null }, g.slots[1]] })).toBeNull();
    expect(parseBatteryGame({ ...g, slots: [{ ...g.slots[0], kind: "fast" }, { ...g.slots[1], kind: "fast" }] })).toBeNull();
    expect(parseBatteryGame({ ...g, slots: [{ ...g.slots[0], kind: "fast" }, g.slots[1]] })).not.toBeNull();
  });

  const action = (seq: number, f: Record<string, unknown> = {}) => ({
    seq,
    kind: "attack",
    actorId: A,
    targetId: B,
    slotId: null,
    delta: -1,
    batteryKind: null,
    word: null,
    at: 1,
    ...f,
  });

  it("모르는 참가자를 가리키는 승자·최근 줍기·행동은 거절", () => {
    const g = make();
    expect(parseBatteryGame({ ...g, winnerId: "zzzz-9999" })).toBeNull();
    expect(parseBatteryGame({ ...g, recentPickups: [{ slotId: 0, spawnId: 1, byId: "zzzz-9999", at: 1 }] })).toBeNull();
    expect(parseBatteryGame({ ...g, recentActions: [action(1, { actorId: "zzzz-9999" })] })).toBeNull();
    expect(parseBatteryGame({ ...g, recentActions: [action(1, { kind: "teleport" })] })).toBeNull();
  });

  it("최근 행동(recentActions): 최대 6개, seq 는 1 이상 정수로 엄격히 오름차순", () => {
    const g = make();
    const six = [3, 4, 5, 6, 7, 8].map((n) => action(n));
    expect(parseBatteryGame(wire({ ...g, recentActions: six }))?.recentActions.map((a) => a.seq)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(parseBatteryGame({ ...g, recentActions: [...six, action(9)] })).toBeNull();
    expect(parseBatteryGame({ ...g, recentActions: [action(2), action(2)] })).toBeNull();
    expect(parseBatteryGame({ ...g, recentActions: [action(3), action(2)] })).toBeNull();
    expect(parseBatteryGame({ ...g, recentActions: [action(0)] })).toBeNull();
    expect(parseBatteryGame({ ...g, recentActions: [action(1.5)] })).toBeNull();
    expect(parseBatteryGame({ ...g, recentActions: null })).toBeNull();
    const { recentActions: _drop, ...noActions } = g;
    void _drop;
    expect(parseBatteryGame(noActions)).toBeNull();
  });

  it("객체가 아니면 null", () => {
    expect(parseBatteryGame(null)).toBeNull();
    expect(parseBatteryGame("x")).toBeNull();
    expect(parseBatteryGame([])).toBeNull();
  });
});

describe("이벤트 검증(parseBatteryEvent)", () => {
  const g = make();
  const events: BatteryEvent[] = [
    { type: "start", playerId: A, game: 1, sentAt: 5, snapshot: g },
    { type: "state", playerId: A, game: 1, sentAt: 6, snapshot: g },
    { type: "claim", playerId: B, game: 1, kind: "attack", targetId: A, word: g.players[0].attackWord ?? "" },
    { type: "claim", playerId: B, game: 1, kind: "floor", slotId: 0, spawnId: 1, word: g.slots[0].word ?? "" },
    { type: "stolen", playerId: A, game: 1, to: B, byId: A, word: g.slots[0].word ?? "" },
    { type: "late", playerId: A, game: 1, to: B, word: g.slots[0].word ?? "" },
    { type: "sync", playerId: B, game: 0 },
    { type: "rematch", playerId: B, game: 1 },
    { type: "intent", playerId: B, game: 1, seq: 3, target: { kind: "attack", targetId: A }, progress: 0.5 },
    { type: "intent", playerId: B, game: 1, seq: 4, target: { kind: "floor", slotId: 1, spawnId: 2 }, progress: 0.25 },
    { type: "intent", playerId: B, game: 1, seq: 5, target: null, progress: 0 },
  ];
  it("모든 종류가 왕복해도 같다", () => {
    for (const e of events) expect(parseBatteryEvent(wire(e)), e.type).toEqual(e);
  });

  it("판 상태는 그 판의 방장만 보낸다(보낸 사람·판 번호 불일치 거절)", () => {
    expect(parseBatteryEvent({ type: "state", playerId: B, game: 1, sentAt: 1, snapshot: g })).toBeNull();
    expect(parseBatteryEvent({ type: "start", playerId: A, game: 2, sentAt: 1, snapshot: g })).toBeNull();
  });

  it("claim: 공격은 targetId, 바닥은 slotId(0·1) + spawnId 가 꼭 있어야 한다", () => {
    const word = g.slots[0].word;
    expect(parseBatteryEvent({ type: "claim", playerId: B, game: 1, kind: "attack", word: g.players[0].attackWord })).toBeNull();
    expect(parseBatteryEvent({ type: "claim", playerId: B, game: 1, kind: "floor", slotId: 0, word })).toBeNull();
    expect(parseBatteryEvent({ type: "claim", playerId: B, game: 1, kind: "floor", spawnId: 1, word })).toBeNull();
    expect(parseBatteryEvent({ type: "claim", playerId: B, game: 1, kind: "floor", slotId: 2, spawnId: 1, word })).toBeNull();
    expect(parseBatteryEvent({ type: "claim", playerId: B, game: 1, kind: "floor", slotId: 0, spawnId: 1.5, word })).toBeNull();
    expect(parseBatteryEvent({ type: "claim", playerId: B, game: 1, kind: "floor", slotId: 0, spawnId: 1, word: "없는말말" })).toBeNull();
    expect(parseBatteryEvent({ type: "claim", playerId: B, game: 1, kind: "heal", word })).toBeNull();
  });

  it("intent: 목표 모양·진행률(0..1)·seq 를 검증하고, 목표가 없으면 진행률 0", () => {
    const base = { type: "intent", playerId: B, game: 1, seq: 1 };
    expect(parseBatteryEvent({ ...base, target: { kind: "attack", targetId: A }, progress: 1.2 })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: { kind: "attack", targetId: A }, progress: -0.1 })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: { kind: "attack", targetId: A }, progress: "0.5" })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: { kind: "attack" }, progress: 0.5 })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: { kind: "floor", slotId: 2, spawnId: 1 }, progress: 0.5 })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: { kind: "floor", slotId: 0, spawnId: 0 }, progress: 0.5 })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: { kind: "warp" }, progress: 0.5 })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: null, progress: 0.5 })).toEqual({ ...base, target: null, progress: 0 });
    expect(parseBatteryEvent({ ...base, seq: -1, target: null, progress: 0 })).toBeNull();
    expect(parseBatteryEvent({ ...base, target: { kind: "attack", targetId: A, extra: "x".repeat(500) }, progress: 0.5 })).toEqual({
      ...base,
      target: { kind: "attack", targetId: A },
      progress: 0.5,
    });
  });

  it("글자 단위 진행률 같은 모르는 종류·이상한 값은 버린다", () => {
    expect(parseBatteryEvent({ type: "progress", playerId: B, game: 1, typed: "사" })).toBeNull();
    expect(parseBatteryEvent({ type: "sync", playerId: "", game: 1 })).toBeNull();
    expect(parseBatteryEvent({ type: "sync", playerId: B, game: -1 })).toBeNull();
    expect(parseBatteryEvent({ type: "stolen", playerId: A, game: 1, to: B, word: g.slots[0].word })).toBeNull();
    expect(parseBatteryEvent(null)).toBeNull();
  });
});

describe("wordPacks 직렬화·폴백", () => {
  it("wordPacks 를 그대로 살리고, 없거나 이상하면 ['daily'] 폴백", () => {
    const g = createBatteryGame({ game: 1, hostId: A, startAt: 1000, roster: [{ playerId: A, nickname: "철수", character: "mieum" }, { playerId: B, nickname: "영희", character: "ieung" }], rng: () => 0, wordPacks: ["idiom"] });
    expect(parseBatteryGame(g)?.wordPacks).toEqual(["idiom"]);
    const legacy = { ...g } as Record<string, unknown>;
    delete legacy.wordPacks;
    expect(parseBatteryGame(legacy)?.wordPacks).toEqual(["daily"]);
    expect(parseBatteryGame({ ...g, wordPacks: ["nope"] })?.wordPacks).toEqual(["daily"]);
    expect(parseBatteryGame({ ...g, wordPacks: ["cs", "economy"] })?.wordPacks).toEqual(["daily"]);
    expect(parseBatteryGame({ ...g, wordPacks: ["economy", "idiom", "cs"] })?.wordPacks).toEqual(["idiom"]);
  });
});
