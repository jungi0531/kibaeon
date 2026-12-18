import { describe, expect, it } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { RESPAWN_MS, applyClaim, createBatteryGame, type BatteryGame } from "./engine";
import type { BatteryEvent } from "./protocol";
import {
  BATTERY_START_RESEND_MAX,
  HOST_GONE_GRACE_MS,
  LATE_SHOW_MS,
  PLAYER_GONE_GRACE_MS,
  batteryPhase,
  batteryRoomReducer,
  batteryRoomStatus,
  buildBatteryStart,
  canStartBattery,
  claimFor,
  createBatteryRoomState,
  drainCountdown,
  fromRoomHost,
  hostOfRoom,
  hostTick,
  myTargets,
  newMemberIds,
  pendingBatteryStart,
  resolveClaim,
  respawnStep,
  seatedMembers,
  shouldAcceptRematch,
  showLate,
  stepBatteryStartResend,
  stepLeavers,
  type BatteryRoomState,
} from "./room";

const m = (playerId: string, nickname: string, joinedAt: number, round = 0): PresenceMeta => ({ playerId, nickname, ready: false, joinedAt, round });
const A = m("aaaa-0001", "철수", 1);
const B = m("bbbb-0002", "영희", 2);
const C = m("cccc-0003", "민수", 3);
const D = m("dddd-0004", "지우", 4);
const E = m("eeee-0005", "하나", 5);
const START = 100_000;
const zero = () => 0;

const withMembers = (meId: string, members: PresenceMeta[], now = 0): BatteryRoomState =>
  batteryRoomReducer(createBatteryRoomState(meId), { type: "presence", members, now });

const gameOf = (members: PresenceMeta[] = [A, B, C], hostId = A.playerId): BatteryGame =>
  createBatteryGame({
    game: 1,
    hostId,
    startAt: START,
    roster: members.map((x) => ({ playerId: x.playerId, nickname: x.nickname, character: "mieum" as const })),
    rng: zero,
  });

const stateEvent = (g: BatteryGame, from = g.hostId, sentAt = 0): BatteryEvent => ({ type: "state", playerId: from, game: g.game, sentAt, snapshot: g });

const withGame = (meId: string, g: BatteryGame, members: PresenceMeta[] = [A, B, C]): BatteryRoomState =>
  batteryRoomReducer(withMembers(meId, members), { type: "event", event: stateEvent(g), now: 0 });

describe("입장·정원·방장", () => {
  it("먼저 온 사람(joinedAt)이 방장, 같은 사람 여러 탭은 하나로", () => {
    const s = withMembers(B.playerId, [C, B, A, { ...A, joinedAt: 9 }]);
    expect(s.members.map((x) => x.playerId)).toEqual([A.playerId, B.playerId, C.playerId]);
    expect(hostOfRoom(s)).toBe(A.playerId);
  });
  it("4명까지 입장, 5번째부터 full, 아직 presence 에 없으면 connecting", () => {
    expect(batteryRoomStatus(withMembers(D.playerId, [A, B, C, D]))).toBe("joined");
    expect(batteryRoomStatus(withMembers(E.playerId, [A, B, C, D, E]))).toBe("full");
    expect(batteryRoomStatus(withMembers(E.playerId, [A]))).toBe("connecting");
    expect(seatedMembers(withMembers(A.playerId, [A, B, C, D, E]))).toHaveLength(4);
  });
  it("2명 이상일 때 방장만 시작할 수 있다", () => {
    expect(canStartBattery(withMembers(A.playerId, [A]))).toBe(false);
    expect(canStartBattery(withMembers(A.playerId, [A, B]))).toBe(true);
    expect(canStartBattery(withMembers(B.playerId, [A, B]))).toBe(false);
  });
});

describe("판 상태 받기", () => {
  it("방장이 보낸 더 새 버전만 받는다(오래된 state·중복 무시)", () => {
    const g = gameOf();
    let s = withGame(B.playerId, g);
    expect(s.game).toBe(g);
    const older = { ...g, version: 0 };
    s = batteryRoomReducer(s, { type: "event", event: stateEvent(older), now: 0 });
    expect(s.game).toBe(g);
    const newer = { ...g, version: 3 };
    s = batteryRoomReducer(s, { type: "event", event: stateEvent(newer), now: 0 });
    expect(s.game).toBe(newer);
  });
  it("비방장이 보낸 start/state/late/stolen 은 막는다(fromRoomHost)", () => {
    const fake = gameOf([A, B, C], B.playerId);
    const s = withMembers(C.playerId, [A, B, C]);
    const evil: BatteryEvent = { type: "start", playerId: B.playerId, game: 1, sentAt: 0, snapshot: fake };
    expect(fromRoomHost(s, evil)).toBe(false);
    expect(batteryRoomReducer(s, { type: "event", event: evil, now: 0 }).game).toBeNull();
    const late: BatteryEvent = { type: "late", playerId: B.playerId, game: 1, to: C.playerId, word: "사과" };
    expect(batteryRoomReducer(s, { type: "event", event: late, now: 0 }).late).toBeNull();
    const stolen: BatteryEvent = { type: "stolen", playerId: B.playerId, game: 1, to: C.playerId, byId: B.playerId, word: "사과" };
    expect(batteryRoomReducer(s, { type: "event", event: stolen, now: 0 }).late).toBeNull();
  });
  it("presence 가 비어 있으면 아직 누가 방장인지 몰라서 받지 않는다", () => {
    const s = createBatteryRoomState(B.playerId);
    expect(batteryRoomReducer(s, { type: "event", event: stateEvent(gameOf()), now: 0 }).game).toBeNull();
  });
});

describe("늦었어요 / 채갔어요", () => {
  it("나에게 온 stolen 은 누가 채갔는지, late 는 단어만 기억하고 약 1초 보인다", () => {
    const s0 = withGame(B.playerId, gameOf());
    const s1 = batteryRoomReducer(s0, { type: "event", event: { type: "stolen", playerId: A.playerId, game: 1, to: B.playerId, byId: C.playerId, word: "사과" }, now: 500 });
    expect(s1.late).toEqual({ kind: "stolen", byId: C.playerId, word: "사과", at: 500 });
    expect(showLate(s1, 500 + LATE_SHOW_MS - 1)).toBe(true);
    expect(showLate(s1, 500 + LATE_SHOW_MS)).toBe(false);
    expect(LATE_SHOW_MS).toBe(1000);
    const s2 = batteryRoomReducer(s0, { type: "event", event: { type: "late", playerId: A.playerId, game: 1, to: B.playerId, word: "사과" }, now: 9 });
    expect(s2.late).toEqual({ kind: "late", byId: null, word: "사과", at: 9 });
  });
  it("남에게 간 응답은 무시", () => {
    const s0 = withGame(B.playerId, gameOf());
    const s1 = batteryRoomReducer(s0, { type: "event", event: { type: "late", playerId: A.playerId, game: 1, to: C.playerId, word: "사과" }, now: 1 });
    expect(s1.late).toBeNull();
  });
});

describe("단계", () => {
  it("대기 → 카운트다운 → 경기 → 끝, 명단에 없으면 구경", () => {
    expect(batteryPhase(withMembers(B.playerId, [A, B]), 0)).toBe("waiting");
    const g = gameOf();
    const s = withGame(B.playerId, g);
    expect(batteryPhase(s, START - 1)).toBe("countdown");
    expect(batteryPhase(s, START)).toBe("playing");
    expect(batteryPhase(withGame(D.playerId, g, [A, B, C, D]), START)).toBe("watching");
    const ended = withGame(B.playerId, { ...g, version: 2, endedAt: START + 5, endReason: "survival", winnerId: A.playerId });
    expect(batteryPhase(ended, START + 10)).toBe("finished");
  });
});

describe("방장 이탈·복귀", () => {
  it("방장이 5초 넘게 안 보이면 hostLeft, 판이 끝나기 전에 돌아오면 해제", () => {
    let s = withGame(B.playerId, gameOf());
    s = batteryRoomReducer(s, { type: "presence", members: [B, C], now: 1_000 });
    s = batteryRoomReducer(s, { type: "tick", now: 1_000 + HOST_GONE_GRACE_MS - 1 });
    expect(s.hostLeftGame).toBeNull();
    s = batteryRoomReducer(s, { type: "tick", now: 1_000 + HOST_GONE_GRACE_MS });
    expect(s.hostLeftGame).toBe(1);
    expect(batteryPhase(s, START + 1)).toBe("hostLeft");
    s = batteryRoomReducer(s, { type: "presence", members: [A, B, C], now: 9_000 });
    expect(s.hostLeftGame).toBeNull();
    expect(batteryPhase(s, START + 1)).toBe("playing");
  });
  it("잠깐 사라졌다 돌아오면 다시 센다", () => {
    let s = withGame(B.playerId, gameOf());
    s = batteryRoomReducer(s, { type: "presence", members: [B, C], now: 1_000 });
    s = batteryRoomReducer(s, { type: "presence", members: [A, B, C], now: 3_000 });
    s = batteryRoomReducer(s, { type: "presence", members: [B, C], now: 4_000 });
    s = batteryRoomReducer(s, { type: "tick", now: 4_000 + HOST_GONE_GRACE_MS - 1 });
    expect(s.hostLeftGame).toBeNull();
  });
});

describe("내가 칠 수 있는 단어·claim 만들기", () => {
  it("상대 공격 단어(내 것 제외) + 바닥 단어 2개", () => {
    const g = gameOf();
    const t = myTargets(withGame(B.playerId, g));
    expect(t.attacks.map((a) => a.playerId)).toEqual([A.playerId, C.playerId]);
    expect(t.floors.map((f) => f.slotId)).toEqual([0, 1]);
    expect(t.words).toHaveLength(4);
    expect(t.words).not.toContain(g.players[1].attackWord);
  });
  it("탈락했거나 구경 중이면 칠 단어 없음, 빈 슬롯은 빠진다", () => {
    const g = gameOf();
    const out = { ...g, version: 1, players: g.players.map((p) => (p.playerId === B.playerId ? { ...p, battery: 0, eliminatedAt: START, attackWord: null } : p)) };
    expect(myTargets(withGame(B.playerId, out)).words).toEqual([]);
    expect(myTargets(withGame(D.playerId, g, [A, B, C, D])).words).toEqual([]);
    const empty = { ...g, version: 1, slots: [{ ...g.slots[0], word: null, kind: null, respawnAt: START + RESPAWN_MS }, g.slots[1]] as BatteryGame["slots"] };
    expect(myTargets(withGame(B.playerId, empty)).floors.map((f) => f.slotId)).toEqual([1]);
  });
  it("claimFor: 공격 단어면 targetId, 바닥 단어면 slotId + spawnId, 모르면 null", () => {
    const g = gameOf();
    const s = withGame(B.playerId, g);
    expect(claimFor(s, g.players[0].attackWord ?? "")).toEqual({
      type: "claim",
      playerId: B.playerId,
      game: 1,
      kind: "attack",
      targetId: A.playerId,
      word: g.players[0].attackWord,
    });
    expect(claimFor(s, g.slots[1].word ?? "")).toEqual({ type: "claim", playerId: B.playerId, game: 1, kind: "floor", slotId: 1, spawnId: 2, word: g.slots[1].word });
    expect(claimFor(s, g.players[1].attackWord ?? "")).toBeNull();
    expect(claimFor(s, "없는말말")).toBeNull();
  });
});

describe("방장 판정(resolveClaim)", () => {
  it("유효하면 state, 이미 주운 바닥은 stolen(byId), 바뀐 공격 단어는 late, 다른 판은 late", () => {
    const g = gameOf();
    const s = withGame(B.playerId, g);
    const floorB = claimFor(s, g.slots[0].word ?? "");
    const floorC = claimFor(withGame(C.playerId, g), g.slots[0].word ?? "");
    if (!floorB || !floorC) throw new Error("claim");
    const r1 = resolveClaim(g, floorB, START + 1_000, zero);
    if (r1.kind !== "state") throw new Error(r1.kind);
    expect(resolveClaim(r1.game, floorC, START + 1_001, zero)).toEqual({ kind: "stolen", byId: B.playerId });
    const atk = claimFor(s, g.players[2].attackWord ?? "");
    const atkA = claimFor(withGame(A.playerId, g), g.players[2].attackWord ?? "");
    if (atk?.kind !== "attack" || !atkA) throw new Error("claim");
    const r2 = resolveClaim(g, atkA, START + 1_000, zero);
    if (r2.kind !== "state") throw new Error(r2.kind);
    expect(resolveClaim(r2.game, atk, START + 1_001, zero)).toEqual({ kind: "late" });
    expect(resolveClaim(g, { ...atk, game: 2 }, START + 1_000, zero)).toEqual({ kind: "late" });
    expect(resolveClaim(g, { ...atk, targetId: B.playerId }, START + 1_000, zero)).toEqual({ kind: "ignore" });
  });
});

describe("0.5초 리스폰 타이머 안전장치(respawnStep)", () => {
  const picked = (): BatteryGame => {
    const g = gameOf();
    const r = applyClaim(g, { playerId: B.playerId, kind: "floor", slotId: 0, spawnId: 1, word: g.slots[0].word ?? "" }, START + 1_000, zero);
    if (!r.ok) throw new Error("claim");
    return r.game;
  };
  it("같은 판·진행 중이면 새 배터리 상태", () => {
    const next = respawnStep(picked(), 1, START + 1_000 + RESPAWN_MS, zero);
    expect(next?.slots[0].spawnId).toBe(3);
  });
  it("판이 끝났으면 null(유령 state 를 보내지 않는다)", () => {
    const g = { ...picked(), endedAt: START + 1_200, endReason: "survival" as const, winnerId: B.playerId };
    expect(respawnStep(g, 1, START + 5_000, zero)).toBeNull();
  });
  it("판 번호가 바뀌었으면(새 판) null", () => {
    const g = { ...picked(), game: 2 };
    expect(respawnStep(g, 1, START + 5_000, zero)).toBeNull();
  });
  it("상태가 없거나 바뀐 게 없으면 null", () => {
    expect(respawnStep(null, 1, START, zero)).toBeNull();
    expect(respawnStep(gameOf(), 1, START + 1, zero)).toBeNull();
  });
});

describe("방장 틱(hostTick)", () => {
  it("밀린 방전과 리스폰을 함께 적용, 바뀐 게 없으면 같은 객체", () => {
    const g = gameOf();
    expect(hostTick(g, START + 1, zero)).toBe(g);
    const next = hostTick(g, START + 12_000, zero);
    expect(next.drains).toBe(1);
  });
});

describe("다음 방전 카운트다운", () => {
  it("올림한 초와 종류", () => {
    const g = gameOf();
    expect(drainCountdown(g, START)).toEqual({ kind: "drain", seconds: 12 });
    expect(drainCountdown(g, START + 11_001)).toEqual({ kind: "drain", seconds: 1 });
    expect(drainCountdown(g, START + 116_000)).toEqual({ kind: "limit", seconds: 4 });
    expect(drainCountdown(g, START - 2_000)).toEqual({ kind: "drain", seconds: 12 });
  });
});

describe("시작·다시 보내기·다시 하기", () => {
  it("buildBatteryStart: 판 번호 +1, 카운트다운 뒤 시작, 먼저 온 4명", () => {
    const s = withMembers(A.playerId, [A, B, C, D, E]);
    const e = buildBatteryStart(s, 10_000, zero);
    expect(e.game).toBe(1);
    expect(e.snapshot.startAt).toBe(13_000);
    expect(e.snapshot.players).toHaveLength(4);
    expect(e.snapshot.hostId).toBe(A.playerId);
  });
  it("buildBatteryStart: 첫 판은 6종 중 랜덤 맵, 리매치는 직전 맵을 빼고 고른다", () => {
    const s = withMembers(A.playerId, [A, B]);
    const first = buildBatteryStart(s, 0, () => 0.5);
    expect(first.snapshot.mapId).toBe("workshop");
    const ended = { ...first.snapshot, endedAt: 1, winnerId: A.playerId, endReason: "full" as const };
    const again = buildBatteryStart({ ...s, game: ended }, 0, () => 0.5);
    expect(again.game).toBe(2);
    // workshop 을 뺀 [desk, grid, cafe, picnic, board] 중 0.5 → cafe
    expect(again.snapshot.mapId).toBe("cafe");
    for (let i = 0; i < 30; i++) {
      const next = buildBatteryStart({ ...s, game: ended }, 0, () => i / 30);
      expect(next.snapshot.mapId).not.toBe("workshop");
    }
  });
  it("start 는 받지 못한 참가자가 있는 동안 1초 간격으로 최대 15번", () => {
    let s = withMembers(A.playerId, [A, B]);
    const e = buildBatteryStart(s, 0, zero);
    s = batteryRoomReducer(s, { type: "event", event: e, now: 0 });
    let pending = pendingBatteryStart(e, 0);
    expect(stepBatteryStartResend(s, pending, 999).send).toBe(false);
    let sent = 0;
    for (let t = 1_000; t <= 30_000; t += 1_000) {
      const step = stepBatteryStartResend(s, pending, t);
      if (step.send) sent += 1;
      if (!step.pending) break;
      pending = step.pending;
    }
    expect(sent).toBe(BATTERY_START_RESEND_MAX);
    // B 가 받으면(presence round) 멈춘다
    const got = batteryRoomReducer(s, { type: "presence", members: [A, { ...B, round: 1 }], now: 0 });
    expect(stepBatteryStartResend(got, pendingBatteryStart(e, 0), 5_000)).toEqual({ send: false, pending: null });
  });
  it("끝난 판의 rematch 는 방장이 받아 새 판", () => {
    const g = { ...gameOf([A, B]), version: 3, endedAt: START + 1, endReason: "survival" as const, winnerId: A.playerId };
    const s = withGame(A.playerId, g, [A, B]);
    expect(shouldAcceptRematch(s, { type: "rematch", playerId: B.playerId, game: 1 })).toBe(true);
    expect(shouldAcceptRematch(s, { type: "rematch", playerId: B.playerId, game: 0 })).toBe(false);
    const live = withGame(A.playerId, gameOf([A, B]), [A, B]);
    expect(shouldAcceptRematch(live, { type: "rematch", playerId: B.playerId, game: 1 })).toBe(false);
  });
});

describe("나간 참가자(stepLeavers)", () => {
  it("일반 참가자가 5초 넘게 안 보이면 이탈자, 돌아오면 다시 센다, 방장 본인은 보지 않는다", () => {
    let s = withGame(A.playerId, gameOf());
    s = batteryRoomReducer(s, { type: "presence", members: [A, C], now: 0 });
    let step = stepLeavers(s, null, 1_000);
    expect(step.leavers).toEqual([]);
    step = stepLeavers(s, step.watch, 1_000 + PLAYER_GONE_GRACE_MS);
    expect(step.leavers).toEqual([B.playerId]);
    const back = batteryRoomReducer(s, { type: "presence", members: [A, B, C], now: 0 });
    expect(stepLeavers(back, step.watch, 9_000).watch?.since).toEqual({});
  });
  it("방장이 아니거나 판이 끝났으면 비운다", () => {
    expect(stepLeavers(withGame(B.playerId, gameOf()), null, 0)).toEqual({ watch: null, leavers: [] });
  });
});

describe("newMemberIds", () => {
  it("새로 들어온 사람만", () => {
    expect(newMemberIds([A.playerId], [A, B])).toEqual([B.playerId]);
  });
});

describe("intent 받기(아레나 연출용)", () => {
  const intent = (playerId: string, seq: number, game = 1): BatteryEvent => ({
    type: "intent",
    playerId,
    game,
    seq,
    target: { kind: "attack", targetId: C.playerId },
    progress: 0.3,
  });

  it("방장이 아닌 참가자도 직접 보낸 intent 를 받는다(fromRoomHost 검증 대상 아님)", () => {
    const s = batteryRoomReducer(withGame(A.playerId, gameOf()), { type: "event", event: intent(B.playerId, 1), now: 50 });
    expect(s.intents[B.playerId]).toMatchObject({ seq: 1, progress: 0.3, at: 50 });
  });

  it("오래된 seq·다른 판·판 없음은 버린다", () => {
    let s = withGame(A.playerId, gameOf());
    s = batteryRoomReducer(s, { type: "event", event: intent(B.playerId, 3), now: 1 });
    expect(batteryRoomReducer(s, { type: "event", event: intent(B.playerId, 2), now: 2 })).toBe(s);
    expect(batteryRoomReducer(s, { type: "event", event: intent(B.playerId, 9, 2), now: 2 })).toBe(s);
    const empty = withMembers(A.playerId, [A, B, C]);
    expect(batteryRoomReducer(empty, { type: "event", event: intent(B.playerId, 1), now: 1 })).toBe(empty);
  });

  it("새 판 상태를 받으면 지난 판 intent 를 비운다(같은 판 state 는 유지)", () => {
    let s = withGame(B.playerId, gameOf());
    s = batteryRoomReducer(s, { type: "event", event: intent(C.playerId, 1), now: 1 });
    const g1 = { ...gameOf(), version: 1 };
    s = batteryRoomReducer(s, { type: "event", event: stateEvent(g1), now: 2 });
    expect(s.intents[C.playerId]).toBeDefined();
    const g2 = { ...gameOf(), game: 2 };
    s = batteryRoomReducer(s, { type: "event", event: stateEvent(g2), now: 3 });
    expect(s.intents).toEqual({});
  });
});

describe("buildBatteryStart 단어 모음 유지", () => {
  it("첫 판은 initialWordPacks, 리매치에서는 직전 판의 wordPacks 를 유지한다", () => {
    const s = withMembers(A.playerId, [A, B]);
    const ev1 = buildBatteryStart(s, 1000, () => 0.2, ["idiom", "economy"]);
    expect(ev1.snapshot.wordPacks).toEqual(["idiom", "economy"]);
    const s2 = batteryRoomReducer(s, { type: "event", event: ev1, now: 1000 });
    const ev2 = buildBatteryStart(s2, 5000, () => 0.7);
    expect(ev2.snapshot.wordPacks).toEqual(["idiom", "economy"]);
  });
});
