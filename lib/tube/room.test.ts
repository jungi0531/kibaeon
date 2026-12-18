import { describe, expect, it } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { COUNTDOWN_MS, createTubeGame, type TubeGame } from "./engine";
import type { TubeEvent } from "./protocol";
import {
  HOST_GONE_GRACE_MS,
  LATE_SHOW_MS,
  PLAYER_GONE_GRACE_MS,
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
  stepLeavers,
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
    const early = member(B.playerId, 5);
    let s = withMembers(B.playerId, [A, early]);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(gameOf(B.playerId, [B.playerId, A.playerId])), now: 1 });
    // B 가 재접속해 presence 순서가 뒤로 밀려도 판의 방장은 그대로
    s = tubeRoomReducer(s, { type: "presence", members: [A, B], now: 2 });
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

  it("경기 중 방장이 presence 에서 잠깐 사라지는 건 기다리고, 오래 사라지면 종료 안내", () => {
    let s = joined(B.playerId);
    s = tubeRoomReducer(s, { type: "presence", members: [B], now: 20_000 });
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS - 1 });
    expect(tubePhase(s, 20_000 + HOST_GONE_GRACE_MS - 1)).toBe("playing");
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS });
    expect(tubePhase(s, 20_000 + HOST_GONE_GRACE_MS)).toBe("hostLeft");
    s = tubeRoomReducer(s, { type: "tick", now: 29_000 });
    expect(tubePhase(s, 29_000)).toBe("hostLeft");
  });

  it("오래 사라졌던 방장이 다시 나타나면 종료 안내를 풀고 이어서 한다", () => {
    let s = joined(B.playerId);
    s = tubeRoomReducer(s, { type: "presence", members: [B], now: 20_000 });
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS });
    expect(s.hostLeftGame).toBe(1);
    // 재접속하면 joinedAt 이 바뀌어 presence 순서가 뒤로 갈 수 있다
    s = tubeRoomReducer(s, { type: "presence", members: [B, member(A.playerId, 99)], now: 30_000 });
    expect(s.hostLeftGame).toBeNull();
    expect(tubePhase(s, 30_000)).toBe("playing");
    expect(hostOfRoom(s)).toBe(A.playerId);
    // 돌아온 방장의 state 는 받는다
    s = tubeRoomReducer(s, { type: "event", event: stateEvent({ ...g, version: 7 }), now: 30_100 });
    expect(s.game?.version).toBe(7);
  });

  it("방장이 돌아와도 판이 이미 끝났거나 다른 판이면 영향 없음", () => {
    let s = joined(B.playerId);
    s = tubeRoomReducer(s, { type: "presence", members: [B], now: 20_000 });
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS });
    const other = { ...s, hostLeftGame: 99 };
    const back = tubeRoomReducer(other, { type: "presence", members: [A, B], now: 30_000 });
    expect(back.hostLeftGame).toBe(99);
    const endedGame = { ...s, game: { ...g, endedAt: 15_000 } };
    expect(tubeRoomReducer(endedGame, { type: "presence", members: [A, B], now: 30_000 }).hostLeftGame).toBe(1);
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

describe("방장만 판 상태를 보낼 수 있다", () => {
  it("방장이 아닌 사람의 가짜 start 는 버린다", () => {
    const fake = gameOf(B.playerId, [B.playerId, C.playerId]);
    const s = withMembers(C.playerId, [A, B, C]);
    const after = tubeRoomReducer(s, { type: "event", event: { type: "start", playerId: B.playerId, game: 1, sentAt: 0, snapshot: fake }, now: 1 });
    expect(after.game).toBeNull();
  });

  it("경기 중 그 판 방장이 아닌 사람의 state 는 버린다(새 판 번호여도)", () => {
    let s = withMembers(C.playerId, [A, B, C]);
    const real = gameOf(A.playerId, [A.playerId, C.playerId]);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(real), now: 1 });
    const fake = { ...gameOf(B.playerId, [B.playerId, C.playerId]), version: 50 };
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(fake), now: 2 });
    expect(s.game?.hostId).toBe(A.playerId);
    const fakeNext = gameOf(B.playerId, [B.playerId, C.playerId], 20_000, 2);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(fakeNext), now: 3 });
    expect(s.game?.game).toBe(1);
  });

  it("presence 가 아직 비어 있으면(막 들어옴) 받지 않는다 → sync 로 다시 받는다", () => {
    const g = gameOf(A.playerId, [A.playerId, B.playerId]);
    let s = createTubeRoomState(C.playerId);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(g), now: 1 });
    expect(s.game).toBeNull();
    s = tubeRoomReducer(s, { type: "presence", members: [A, B, C], now: 2 });
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(g), now: 3 });
    expect(s.game?.game).toBe(1);
  });

  it("대기실에서 방장이 바뀌면 새 방장의 start 를 받는다", () => {
    let s = withMembers(C.playerId, [A, B, C]);
    s = tubeRoomReducer(s, { type: "presence", members: [B, C], now: 1 });
    const g = gameOf(B.playerId, [B.playerId, C.playerId]);
    s = tubeRoomReducer(s, { type: "event", event: { type: "start", playerId: B.playerId, game: 1, sentAt: 0, snapshot: g }, now: 2 });
    expect(s.game?.hostId).toBe(B.playerId);
  });

  it("끝난 판 뒤 새 판은 지금 방장(presence 맨 앞)이 보낸 것만", () => {
    let s = withMembers(C.playerId, [A, B, C]);
    const ended = { ...gameOf(A.playerId, [A.playerId, C.playerId]), version: 3, endedAt: 30_000, endReason: "survival" as const, winnerId: A.playerId };
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(ended), now: 1 });
    const byB = gameOf(B.playerId, [B.playerId, C.playerId], 40_000, 2);
    expect(tubeRoomReducer(s, { type: "event", event: stateEvent(byB), now: 2 }).game?.game).toBe(1);
    const byA = gameOf(A.playerId, [A.playerId, C.playerId], 40_000, 2);
    expect(tubeRoomReducer(s, { type: "event", event: stateEvent(byA), now: 2 }).game?.game).toBe(2);
  });

  it("방장이 오래 사라져 끝난 판 뒤, 새 방장의 새 판은 받는다", () => {
    let s = withMembers(C.playerId, [A, B, C]);
    s = tubeRoomReducer(s, { type: "event", event: stateEvent(gameOf(A.playerId, [A.playerId, B.playerId, C.playerId])), now: 1 });
    s = tubeRoomReducer(s, { type: "presence", members: [B, C], now: 20_000 });
    s = tubeRoomReducer(s, { type: "tick", now: 20_000 + HOST_GONE_GRACE_MS });
    expect(s.hostLeftGame).toBe(1);
    const next = gameOf(B.playerId, [B.playerId, C.playerId], 40_000, 2);
    s = tubeRoomReducer(s, { type: "event", event: { type: "start", playerId: B.playerId, game: 2, sentAt: 0, snapshot: next }, now: 30_000 });
    expect(s.game?.game).toBe(2);
  });

  it("late 도 방장이 보낸 것만", () => {
    const s = withMembers(B.playerId, [A, B, C]);
    const fake = tubeRoomReducer(s, { type: "event", event: { type: "late", playerId: C.playerId, game: 1, to: B.playerId, word: "사과" }, now: 1 });
    expect(fake.late).toBeNull();
  });
});

describe("나간 참가자 살피기(stepLeavers, 방장)", () => {
  const g = gameOf(A.playerId, [A.playerId, B.playerId, C.playerId], 10_000);
  const hostState = (members: PresenceMeta[], game: TubeGame = g): TubeRoomState => ({ ...withMembers(A.playerId, members), game });

  it("5초 넘게 사라진 사람만 나간 사람(경계: 5초 정각부터)", () => {
    const s = hostState([A, C]);
    let step = stepLeavers(s, null, 20_000);
    expect(step.leavers).toEqual([]);
    step = stepLeavers(s, step.watch, 20_000 + PLAYER_GONE_GRACE_MS - 1);
    expect(step.leavers).toEqual([]);
    step = stepLeavers(s, step.watch, 20_000 + PLAYER_GONE_GRACE_MS);
    expect(step.leavers).toEqual([B.playerId]);
  });

  it("5초 안에 돌아오면 나간 게 아니다(다시 사라지면 처음부터 센다)", () => {
    let step = stepLeavers(hostState([A, C]), null, 20_000);
    step = stepLeavers(hostState([A, B, C]), step.watch, 23_000);
    expect(step.leavers).toEqual([]);
    step = stepLeavers(hostState([A, C]), step.watch, 24_000);
    step = stepLeavers(hostState([A, C]), step.watch, 20_000 + PLAYER_GONE_GRACE_MS + 1);
    expect(step.leavers).toEqual([]);
    step = stepLeavers(hostState([A, C]), step.watch, 24_000 + PLAYER_GONE_GRACE_MS);
    expect(step.leavers).toEqual([B.playerId]);
  });

  it("이미 탈락한 사람은 무시", () => {
    const out = { ...g, players: g.players.map((p) => (p.playerId === B.playerId ? { ...p, tubes: 0, eliminatedAt: 1, attackWord: null, healWord: null } : p)) };
    let step = stepLeavers(hostState([A, C], out), null, 20_000);
    step = stepLeavers(hostState([A, C], out), step.watch, 20_000 + PLAYER_GONE_GRACE_MS);
    expect(step.leavers).toEqual([]);
  });

  it("방장 본인은 제외, 방장이 아니면 아무것도 하지 않는다", () => {
    const self = { ...hostState([B, C]), members: [B, C] };
    let step = stepLeavers(self, null, 20_000);
    step = stepLeavers(self, step.watch, 20_000 + PLAYER_GONE_GRACE_MS);
    expect(step.leavers).toEqual([]);
    const guest: TubeRoomState = { ...withMembers(C.playerId, [C]), game: g };
    let other = stepLeavers(guest, null, 20_000);
    other = stepLeavers(guest, other.watch, 20_000 + PLAYER_GONE_GRACE_MS);
    expect(other).toEqual({ watch: null, leavers: [] });
  });

  it("판이 끝났거나 새 판이면 처음부터", () => {
    let step = stepLeavers(hostState([A, C]), null, 20_000);
    const ended = hostState([A, C], { ...g, endedAt: 21_000 });
    expect(stepLeavers(ended, step.watch, 30_000)).toEqual({ watch: null, leavers: [] });
    const next = hostState([A, C], { ...g, game: 2 });
    step = stepLeavers(next, step.watch, 20_000 + PLAYER_GONE_GRACE_MS);
    expect(step.leavers).toEqual([]);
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
