import { describe, expect, it } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { COUNTDOWN_MS, createTubeGame, type TubeGame } from "./engine";
import type { TubeEvent } from "./protocol";
import {
  HOST_GONE_GRACE_MS,
  LATE_SHOW_MS,
  TUBE_START_RESEND_MAX,
  buildTubeStart,
  canStartTube,
  createTubeRoomState,
  hostOfRoom,
  isRoomHost,
  myCards,
  newMemberIds,
  pendingTubeStart,
  resolveClaim,
  rosterOf,
  shouldAcceptRematch,
  showLate,
  sinkCountdown,
  stepTubeStartResend,
  tubePhase,
  tubeRoomReducer,
  tubeRoomStatus,
  type TubeRoomState,
} from "./room";

const member = (playerId: string, joinedAt: number, round = 0): PresenceMeta => ({
  playerId,
  nickname: playerId.slice(0, 4),
  ready: false,
  joinedAt,
  round,
  character: "ieung",
});

const A = member("aaaa-0001", 10);
const B = member("bbbb-0002", 20);
const C = member("cccc-0003", 30);
const D = member("dddd-0004", 40);
const E = member("eeee-0005", 50);

const withMembers = (meId: string, members: PresenceMeta[], now = 0): TubeRoomState =>
  tubeRoomReducer(createTubeRoomState(meId), { type: "presence", members, now });

const gameOf = (hostId: string, ids: string[], startAt = 10_000, game = 1): TubeGame =>
  createTubeGame({
    game,
    hostId,
    startAt,
    roster: ids.map((playerId) => ({ playerId, nickname: playerId.slice(0, 4), character: "mieum" as const })),
    rng: () => 0.4,
  });

const stateEvent = (snapshot: TubeGame, sentAt = 0): TubeEvent => ({
  type: "state",
  playerId: snapshot.hostId,
  game: snapshot.game,
  sentAt,
  snapshot,
});

describe("방 인원·방장", () => {
  it("입장 순(joinedAt, 같으면 playerId)으로 정렬, 맨 앞이 방장", () => {
    const s = withMembers(B.playerId, [C, B, A]);
    expect(s.members.map((m) => m.playerId)).toEqual([A.playerId, B.playerId, C.playerId]);
    expect(hostOfRoom(s)).toBe(A.playerId);
    expect(isRoomHost(s)).toBe(false);
  });

  it("presence 에 내가 없으면 아직 들어가는 중, 5번째부터는 가득 참", () => {
    expect(tubeRoomStatus(withMembers(A.playerId, []))).toBe("connecting");
    expect(tubeRoomStatus(withMembers(D.playerId, [A, B, C, D, E]))).toBe("joined");
    expect(tubeRoomStatus(withMembers(E.playerId, [A, B, C, D, E]))).toBe("full");
  });

  it("대기실에서 방장이 나가면 다음으로 먼저 온 사람이 방장", () => {
    let s = withMembers(B.playerId, [A, B, C]);
    s = tubeRoomReducer(s, { type: "presence", members: [B, C], now: 1 });
    expect(hostOfRoom(s)).toBe(B.playerId);
    expect(isRoomHost(s)).toBe(true);
  });

  it("경기 중에는 그 판의 방장이 방장(presence 순서와 상관없이)", () => {
    let s = withMembers(B.playerId, [A, B]);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(gameOf(B.playerId, [B.playerId, A.playerId])), now: 1 });
    expect(hostOfRoom(s)).toBe(B.playerId);
  });

  it("시작 가능: 방장 + 2명 이상 + 경기 중이 아님", () => {
    expect(canStartTube(withMembers(A.playerId, [A]))).toBe(false);
    expect(canStartTube(withMembers(A.playerId, [A, B]))).toBe(true);
    expect(canStartTube(withMembers(B.playerId, [A, B]))).toBe(false);
  });

  it("참가자 명단: 먼저 온 4명", () => {
    const s = withMembers(A.playerId, [E, D, C, B, A]);
    expect(rosterOf(s).map((r) => r.playerId)).toEqual([A, B, C, D].map((m) => m.playerId));
    expect(rosterOf(s)[0].character).toBe("ieung");
  });

  it("newMemberIds: 새로 들어온 사람만", () => {
    expect(newMemberIds(["a", "b"], [member("a", 1), member("c", 2)])).toEqual(["c"]);
    expect(newMemberIds([], [])).toEqual([]);
  });
});

describe("판 상태 받기", () => {
  it("같은 판은 버전이 오른 것만, 새 판은 바로 받는다(오래된 state 무시)", () => {
    const g1 = gameOf(A.playerId, [A.playerId, B.playerId]);
    let s = withMembers(B.playerId, [A, B]);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent({ ...g1, version: 3 }), now: 1 });
    s = tubeRoomReducer(s, { type: "event", event: stateEvent({ ...g1, version: 2 }), now: 2 });
    expect(s.game?.version).toBe(3);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent({ ...g1, version: 3, sinks: 9 }), now: 3 });
    expect(s.game?.sinks).toBe(0); // 같은 버전도 무시
    const g2 = gameOf(A.playerId, [A.playerId, B.playerId], 50_000, 2);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(g2), now: 4 });
    expect(s.game?.game).toBe(2);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent({ ...g1, version: 99 }), now: 5 });
    expect(s.game?.game).toBe(2); // 지난 판은 무시
  });

  it("중복 start 는 무시한다", () => {
    const g = gameOf(A.playerId, [A.playerId, B.playerId]);
    const start: TubeEvent = { type: "start", playerId: A.playerId, game: 1, sentAt: 0, snapshot: g };
    let s = withMembers(B.playerId, [A, B]);
    s = tubeRoomReducer(s, { type: "event", event: start, now: 100 });
    const after = s;
    s = tubeRoomReducer(s, { type: "event", event: start, now: 900 });
    expect(s).toBe(after);
  });

  it("방장 시계와의 차이를 기억한다(표시용)", () => {
    const g = gameOf(A.playerId, [A.playerId, B.playerId]);
    const s = tubeRoomReducer(withMembers(B.playerId, [A, B]), { type: "event", event: stateEvent(g, 1_000), now: 1_250 });
    expect(s.clockOffset).toBe(250);
  });

  it("late 는 나에게 온 것만 잠깐 보인다", () => {
    let s = withMembers(B.playerId, [A, B]);
    const late = (to: string): TubeEvent => ({ type: "late", playerId: A.playerId, game: 1, to, word: "사과" });
    s = tubeRoomReducer(s, { type: "event", event: late(C.playerId), now: 100 });
    expect(showLate(s, 100)).toBe(false);
    s = tubeRoomReducer(s, { type: "event", event: late(B.playerId), now: 100 });
    expect(showLate(s, 100 + LATE_SHOW_MS - 1)).toBe(true);
    expect(showLate(s, 100 + LATE_SHOW_MS)).toBe(false);
  });
});

describe("화면 단계(tubePhase)", () => {
  const g = gameOf(A.playerId, [A.playerId, B.playerId], 10_000);
  const joined = (me: string, members = [A, B]) =>
    tubeRoomReducer(withMembers(me, members), { type: "event", event: stateEvent(g, 0), now: 0 });

  it("판이 없으면 대기실", () => {
    expect(tubePhase(withMembers(A.playerId, [A, B]), 0)).toBe("waiting");
  });

  it("시작 전 카운트다운 → 경기 → 결과", () => {
    const s = joined(B.playerId);
    expect(tubePhase(s, 9_999)).toBe("countdown");
    expect(tubePhase(s, 10_000)).toBe("playing");
    const ended = tubeRoomReducer(s, { type: "event", event: stateEvent({ ...g, version: 5, endedAt: 20_000, endReason: "survival", winnerId: A.playerId }), now: 1 });
    expect(tubePhase(ended, 30_000)).toBe("finished");
  });

  it("명단에 없는 사람은 경기를 구경만 한다", () => {
    const s = joined(C.playerId, [A, B, C]);
    expect(tubePhase(s, 12_000)).toBe("watching");
  });

  it("경기 중 방장이 presence 에서 잠깐 사라지는 건 기다리고, 오래 사라지면 종료 안내(계속 유지)", () => {
    let s = joined(B.playerId);
    s = tubeRoomReducer(s, { type: "presence", members: [B], now: 20_000 });
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS - 1 });
    expect(tubePhase(s, 20_000 + HOST_GONE_GRACE_MS - 1)).toBe("playing");
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS });
    expect(tubePhase(s, 20_000 + HOST_GONE_GRACE_MS)).toBe("hostLeft");
    s = tubeRoomReducer(s, { type: "presence", members: [A, B], now: 30_000 });
    expect(tubePhase(s, 30_000)).toBe("hostLeft");
  });

  it("방장이 금방 돌아오면 이어서 한다", () => {
    let s = joined(B.playerId);
    s = tubeRoomReducer(s, { type: "presence", members: [B], now: 20_000 });
    s = tubeRoomReducer(s, { type: "presence", members: [A, B], now: 21_000 });
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS + 10 });
    expect(tubePhase(s, 20_000 + HOST_GONE_GRACE_MS + 10)).toBe("playing");
  });

  it("끝난 판에서 방장이 나가는 건 종료 안내가 아니다(결과는 그대로)", () => {
    let s = joined(B.playerId);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent({ ...g, version: 2, endedAt: 15_000, endReason: "wipeout" }), now: 1 });
    s = tubeRoomReducer(s, { type: "presence", members: [B], now: 20_000 });
    s = tubeRoomReducer(s, { type: "tick", now: 40_000 });
    expect(tubePhase(s, 40_000)).toBe("finished");
    expect(isRoomHost(s)).toBe(true);
  });
});

describe("내 카드", () => {
  it("상대들의 공격 단어 + 내 회복 단어, 탈락자 단어는 없음", () => {
    let g = gameOf(A.playerId, [A.playerId, B.playerId, C.playerId]);
    g = { ...g, players: g.players.map((p) => (p.playerId === C.playerId ? { ...p, tubes: 0, eliminatedAt: 1, attackWord: null, healWord: null } : p)) };
    const s = tubeRoomReducer(withMembers(A.playerId, [A, B, C]), { type: "event", event: stateEvent(g), now: 0 });
    const cards = myCards(s);
    const a = g.players[0];
    const b = g.players[1];
    expect(cards.attacks).toEqual([{ playerId: B.playerId, word: b.attackWord }]);
    expect(cards.heal).toBe(a.healWord);
    expect(cards.words).toEqual([b.attackWord, a.healWord]);
  });

  it("탈락했거나 명단에 없으면 칠 단어가 없다", () => {
    const g = gameOf(A.playerId, [A.playerId, B.playerId]);
    const s = tubeRoomReducer(withMembers(C.playerId, [A, B, C]), { type: "event", event: stateEvent(g), now: 0 });
    expect(myCards(s).words).toEqual([]);
  });
});

describe("침몰 카운트다운(표시용)", () => {
  it("방장 시계 기준 남은 초(올림)", () => {
    const g = gameOf(A.playerId, [A.playerId, B.playerId], 10_000);
    expect(sinkCountdown(g, 10_000)).toEqual({ kind: "sink", seconds: 12 });
    expect(sinkCountdown(g, 21_001)).toEqual({ kind: "sink", seconds: 1 });
    expect(sinkCountdown(g, 9_000)).toEqual({ kind: "sink", seconds: 13 });
  });
});

describe("start 만들기·다시 보내기", () => {
  it("판 번호는 지난 판 + 1, 시작은 카운트다운 뒤, 명단은 먼저 온 4명", () => {
    let s = withMembers(A.playerId, [A, B, C, D, E]);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(gameOf(A.playerId, [A.playerId, B.playerId], 0, 4)), now: 0 });
    const ev = buildTubeStart(s, 1_000, () => 0.2);
    expect(ev.type).toBe("start");
    expect(ev.game).toBe(5);
    expect(ev.snapshot.startAt).toBe(1_000 + COUNTDOWN_MS);
    expect(ev.snapshot.hostId).toBe(A.playerId);
    expect(ev.snapshot.players.map((p) => p.playerId)).toEqual([A, B, C, D].map((m) => m.playerId));
  });

  const hostWithStart = (members: PresenceMeta[]) => {
    let s = withMembers(A.playerId, members);
    const ev = buildTubeStart(s, 0, () => 0.2);
    s = tubeRoomReducer(s, { type: "event", event: ev, now: 0 });
    return { s, pending: pendingTubeStart(ev, 0) };
  };

  it("참가자 presence 의 판 번호가 낮으면 1초마다 다시 보낸다", () => {
    const { s, pending } = hostWithStart([A, B]);
    expect(stepTubeStartResend(s, pending, 500)).toEqual({ send: false, pending });
    const step = stepTubeStartResend(s, pending, 1_000);
    expect(step.send).toBe(true);
    expect(step.pending?.resends).toBe(1);
  });

  it("모두 받았으면(presence round ≥ 판 번호) 그만", () => {
    const { s, pending } = hostWithStart([A, B]);
    const got = tubeRoomReducer(s, { type: "presence", members: [{ ...A, round: 1 }, { ...B, round: 1 }], now: 500 });
    expect(stepTubeStartResend(got, pending, 1_000)).toEqual({ send: false, pending: null });
  });

  it("최대 횟수까지만", () => {
    const { s, pending } = hostWithStart([A, B]);
    expect(stepTubeStartResend(s, { ...pending, resends: TUBE_START_RESEND_MAX }, 99_999)).toEqual({ send: false, pending: null });
  });

  it("판이 끝났거나 새 판이 시작됐으면 그만", () => {
    const { s, pending } = hostWithStart([A, B]);
    const ended = { ...s, game: s.game ? { ...s.game, endedAt: 5 } : null };
    expect(stepTubeStartResend(ended, pending, 1_000).pending).toBeNull();
    expect(stepTubeStartResend({ ...s, game: null }, pending, 1_000).pending).toBeNull();
  });

  it("명단의 상대가 나갔으면 그 사람은 기다리지 않는다", () => {
    const { s, pending } = hostWithStart([A, B]);
    const gone = tubeRoomReducer(s, { type: "presence", members: [{ ...A, round: 1 }], now: 500 });
    expect(stepTubeStartResend(gone, pending, 1_000).pending).toBeNull();
  });
});

describe("다시 하기 요청", () => {
  const g = gameOf(A.playerId, [A.playerId, B.playerId]);
  const ended = { ...g, version: 3, endedAt: 30_000, endReason: "survival" as const, winnerId: A.playerId };

  it("방장은 끝난 판의 요청을 받으면 새 판을 시작한다", () => {
    const s = tubeRoomReducer(withMembers(A.playerId, [A, B]), { type: "event", event: stateEvent(ended), now: 0 });
    expect(shouldAcceptRematch(s, { type: "rematch", playerId: B.playerId, game: 1 })).toBe(true);
  });

  it("지난 판의 요청·경기 중·방장이 아니면 받지 않는다", () => {
    const s = tubeRoomReducer(withMembers(A.playerId, [A, B]), { type: "event", event: stateEvent(ended), now: 0 });
    expect(shouldAcceptRematch(s, { type: "rematch", playerId: B.playerId, game: 0 })).toBe(false);
    const playing = tubeRoomReducer(withMembers(A.playerId, [A, B]), { type: "event", event: stateEvent(g), now: 0 });
    expect(shouldAcceptRematch(playing, { type: "rematch", playerId: B.playerId, game: 1 })).toBe(false);
    const guest = tubeRoomReducer(withMembers(B.playerId, [A, B]), { type: "event", event: stateEvent(ended), now: 0 });
    expect(shouldAcceptRematch(guest, { type: "rematch", playerId: B.playerId, game: 1 })).toBe(false);
  });

  it("혼자 남았으면 받지 않는다", () => {
    const s = tubeRoomReducer(withMembers(A.playerId, [A]), { type: "event", event: stateEvent(ended), now: 0 });
    expect(shouldAcceptRematch(s, { type: "rematch", playerId: B.playerId, game: 1 })).toBe(false);
  });
});

describe("방장의 청구 처리(resolveClaim)", () => {
  const g = gameOf(A.playerId, [A.playerId, B.playerId], 0);
  const word = g.players[0].attackWord as string;

  it("유효하면 새 상태", () => {
    const r = resolveClaim(g, { playerId: B.playerId, game: 1, word }, 1_000, () => 0.5);
    expect(r.kind).toBe("state");
    if (r.kind === "state") expect(r.game.players[0].tubes).toBe(3);
  });

  it("다른 판의 청구는 늦음", () => {
    expect(resolveClaim(g, { playerId: B.playerId, game: 0, word }, 1_000, () => 0.5)).toEqual({ kind: "late" });
  });

  it("이미 먹힌 단어는 늦음, 받을 수 없는 청구는 무시", () => {
    const first = resolveClaim(g, { playerId: B.playerId, game: 1, word }, 1_000, () => 0.5);
    if (first.kind !== "state") throw new Error("claim");
    expect(resolveClaim(first.game, { playerId: B.playerId, game: 1, word }, 1_100, () => 0.5)).toEqual({ kind: "late" });
    expect(resolveClaim(g, { playerId: "zzzz-9999", game: 1, word }, 1_000, () => 0.5)).toEqual({ kind: "ignore" });
  });
});
