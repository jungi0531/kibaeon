import { describe, expect, it } from "vitest";
import { createBatteryGame, type BatteryGame } from "./engine";
import {
  INTENT_THROTTLE_MS,
  INTENT_TTL_MS,
  intentFor,
  intentSendDecision,
  liveIntent,
  nextIntentExpiry,
  quantizeProgress,
  receiveIntent,
  type ReceivedIntent,
} from "./intent";
import type { BatteryIntentEvent } from "./protocol";

const A = "aaaa-0001";
const B = "bbbb-0002";
const C = "cccc-0003";
const START = 100_000;
const make = (): BatteryGame =>
  createBatteryGame({
    game: 1,
    hostId: A,
    startAt: START,
    roster: [A, B, C].map((playerId, i) => ({ playerId, nickname: `사람${i}`, character: "mieum" as const })),
    rng: () => 0,
  });

describe("상수", () => {
  it("쓰로틀 180ms, TTL 2.5초", () => {
    expect(INTENT_THROTTLE_MS).toBe(180);
    expect(INTENT_TTL_MS).toBe(2500);
  });
});

describe("진행률 양자화(quantizeProgress)", () => {
  it("0.05 단위, 0..1 로 자른다", () => {
    expect(quantizeProgress(0.26)).toBe(0.25);
    expect(quantizeProgress(0.33)).toBe(0.35);
    expect(quantizeProgress(1 / 3)).toBe(0.35);
    expect(quantizeProgress(-1)).toBe(0);
    expect(quantizeProgress(2)).toBe(1);
    expect(quantizeProgress(Number.NaN)).toBe(0);
  });
});

describe("내 intent 만들기(intentFor)", () => {
  const targets = {
    attacks: [{ playerId: B, word: "거미" }],
    floors: [{ slotId: 1 as const, spawnId: 7, word: "사과" }],
  };
  it("공격 단어 → attack 목표, 바닥 단어 → floor 목표(spawnId 포함), 진행률은 자모 기준 양자화", () => {
    expect(intentFor("거미", "거", targets)).toEqual({ target: { kind: "attack", targetId: B }, progress: 0.5 });
    expect(intentFor("사과", "ㅅ", targets)).toEqual({ target: { kind: "floor", slotId: 1, spawnId: 7 }, progress: 0.2 });
  });
  it("목표 없음·사라진 단어·맞지 않는 입력은 초기화(null, 0)", () => {
    expect(intentFor(null, "거", targets)).toEqual({ target: null, progress: 0 });
    expect(intentFor("고래", "ㄱ", targets)).toEqual({ target: null, progress: 0 });
    expect(intentFor("거미", "ㅋ", targets)).toEqual({ target: null, progress: 0 });
  });
});

describe("보낼지 정하기(intentSendDecision)", () => {
  const atk = { kind: "attack" as const, targetId: B };
  const floor = { kind: "floor" as const, slotId: 0 as const, spawnId: 1 };
  it("처음: 목표가 있으면 바로, 없으면 보내지 않는다", () => {
    expect(intentSendDecision(null, { target: atk, progress: 0.2 }, 0)).toEqual({ kind: "send" });
    expect(intentSendDecision(null, { target: null, progress: 0 }, 0)).toEqual({ kind: "skip" });
  });
  it("값이 같으면 보내지 않는다", () => {
    const last = { payload: { target: atk, progress: 0.2 }, at: 0 };
    expect(intentSendDecision(last, { target: { ...atk }, progress: 0.2 }, 1000)).toEqual({ kind: "skip" });
  });
  it("대상이 바뀌거나 초기화되면 쓰로틀과 상관없이 즉시", () => {
    const last = { payload: { target: atk, progress: 0.2 }, at: 1000 };
    expect(intentSendDecision(last, { target: floor, progress: 0.1 }, 1001)).toEqual({ kind: "send" });
    expect(intentSendDecision(last, { target: null, progress: 0 }, 1001)).toEqual({ kind: "send" });
    expect(intentSendDecision(last, { target: { kind: "floor", slotId: 0, spawnId: 2 }, progress: 0.1 }, 1001)).toEqual({ kind: "send" });
  });
  it("같은 대상의 진행률 변화는 180ms 쓰로틀(경계 포함), 그 전이면 보낼 시각", () => {
    const last = { payload: { target: atk, progress: 0.2 }, at: 1000 };
    expect(intentSendDecision(last, { target: atk, progress: 0.4 }, 1100)).toEqual({ kind: "wait", at: 1180 });
    expect(intentSendDecision(last, { target: atk, progress: 0.4 }, 1179)).toEqual({ kind: "wait", at: 1180 });
    expect(intentSendDecision(last, { target: atk, progress: 0.4 }, 1180)).toEqual({ kind: "send" });
  });
});

describe("받기(receiveIntent)", () => {
  const g = make();
  const ev = (f: Partial<BatteryIntentEvent> = {}): BatteryIntentEvent => ({
    type: "intent",
    playerId: B,
    game: 1,
    seq: 1,
    target: { kind: "attack", targetId: C },
    progress: 0.4,
    ...f,
  });
  it("참가자·현재 판·내가 아닌 사람의 더 새 seq 만 받는다", () => {
    const one = receiveIntent({}, ev(), 500, g, A);
    expect(one[B]).toEqual({ target: { kind: "attack", targetId: C }, progress: 0.4, seq: 1, at: 500 });
    const store = { [B]: { target: null, progress: 0, seq: 5, at: 0 } };
    expect(receiveIntent(store, ev({ seq: 5 }), 1, g, A)).toBe(store);
    expect(receiveIntent(store, ev({ seq: 4 }), 1, g, A)).toBe(store);
    expect(receiveIntent(store, ev({ seq: 6 }), 1, g, A)[B].seq).toBe(6);
  });
  it("모르는 사람·다른 판·나 자신·판 없음·탈락자는 버린다(같은 객체)", () => {
    const store = {};
    expect(receiveIntent(store, ev({ playerId: "zzzz-9999" }), 1, g, A)).toBe(store);
    expect(receiveIntent(store, ev({ game: 2 }), 1, g, A)).toBe(store);
    expect(receiveIntent(store, ev(), 1, g, B)).toBe(store);
    expect(receiveIntent(store, ev(), 1, null, A)).toBe(store);
    const out = { ...g, players: g.players.map((p) => (p.playerId === B ? { ...p, eliminatedAt: 1, battery: 0, attackWord: null } : p)) };
    expect(receiveIntent(store, ev(), 1, out, A)).toBe(store);
  });
});

describe("살아 있는 intent(liveIntent)", () => {
  const g = make();
  const got = (f: Partial<ReceivedIntent>): ReceivedIntent => ({ target: { kind: "attack", targetId: C }, progress: 0.4, seq: 1, at: 1000, ...f });
  it("TTL 2.5초 안이면 그대로, 지나면 원위치(null). 경계 2500ms 까지는 살아 있다", () => {
    expect(liveIntent(B, got({}), g, 1000 + INTENT_TTL_MS)).toEqual({ target: { kind: "attack", targetId: C }, progress: 0.4 });
    expect(liveIntent(B, got({}), g, 1001 + INTENT_TTL_MS)).toBeNull();
  });
  it("목표 없음·받은 것 없음은 null", () => {
    expect(liveIntent(B, got({ target: null, progress: 0 }), g, 1000)).toBeNull();
    expect(liveIntent(B, undefined, g, 1000)).toBeNull();
  });
  it("바닥 목표: spawnId 가 지금 슬롯과 다르거나 빈 슬롯이면 null", () => {
    const s0 = g.slots[0];
    expect(liveIntent(B, got({ target: { kind: "floor", slotId: 0, spawnId: s0.spawnId } }), g, 1000)).not.toBeNull();
    expect(liveIntent(B, got({ target: { kind: "floor", slotId: 0, spawnId: s0.spawnId + 10 } }), g, 1000)).toBeNull();
    const empty: BatteryGame = { ...g, slots: [{ ...s0, word: null, kind: null, respawnAt: 5 }, g.slots[1]] };
    expect(liveIntent(B, got({ target: { kind: "floor", slotId: 0, spawnId: s0.spawnId } }), empty, 1000)).toBeNull();
  });
  it("공격 대상이 탈락했거나 보낸 사람 자신·모르는 사람이면 null, 보낸 사람이 탈락해도 null", () => {
    const outC = { ...g, players: g.players.map((p) => (p.playerId === C ? { ...p, eliminatedAt: 1, battery: 0, attackWord: null } : p)) };
    expect(liveIntent(B, got({}), outC, 1000)).toBeNull();
    expect(liveIntent(B, got({ target: { kind: "attack", targetId: B } }), g, 1000)).toBeNull();
    expect(liveIntent(B, got({ target: { kind: "attack", targetId: "zzzz-9999" } }), g, 1000)).toBeNull();
    const outB = { ...g, players: g.players.map((p) => (p.playerId === B ? { ...p, eliminatedAt: 1, battery: 0, attackWord: null } : p)) };
    expect(liveIntent(B, got({}), outB, 1000)).toBeNull();
  });
});

describe("다음 만료 시각(nextIntentExpiry)", () => {
  it("목표가 있는 intent 중 가장 이른 만료 시각(지금 이후), 없으면 null", () => {
    const t = { kind: "attack" as const, targetId: C };
    const store: Record<string, ReceivedIntent> = {
      [B]: { target: t, progress: 0.2, seq: 1, at: 1000 },
      [C]: { target: t, progress: 0.2, seq: 1, at: 500 },
      [A]: { target: null, progress: 0, seq: 1, at: 100 },
    };
    expect(nextIntentExpiry(store, 600)).toBe(500 + INTENT_TTL_MS + 1);
    expect(nextIntentExpiry(store, 500 + INTENT_TTL_MS + 1)).toBe(1000 + INTENT_TTL_MS + 1);
    expect(nextIntentExpiry(store, 1000 + INTENT_TTL_MS + 1)).toBeNull();
    expect(nextIntentExpiry({}, 0)).toBeNull();
  });
});
