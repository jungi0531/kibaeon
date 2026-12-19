import { describe, expect, it } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { COUNTDOWN_MS, QUESTION_MS, REVEAL_MULTI_MS, advanceQuizGame } from "./engine";
import {
  WRONG_COOLDOWN_MS,
  WRONG_TTL_MS,
  buildQuizStart,
  createQuizRoomState,
  quizRoomReducer,
  quizRoomStatus,
  shouldAcceptWrongGuess,
} from "./room";

const member = (id: string, joinedAt: number): PresenceMeta => ({
  playerId: id,
  nickname: id,
  ready: false,
  round: 0,
  character: "mieum",
  joinedAt,
});

describe("퀴즈 방 상태 & 오답 말풍선 방어", () => {
  it("5번째 접속자는 가득 참(full) 상태가 된다", () => {
    let s = createQuizRoomState("p5");
    s = quizRoomReducer(s, {
      type: "presence",
      members: [member("p1", 1), member("p2", 2), member("p3", 3), member("p4", 4), member("p5", 5)],
      now: 100,
    });
    expect(quizRoomStatus(s)).toBe("full");
  });

  it("오답 말풍선은 350ms 쿨다운과 직전 동일 오답을 차단한다", () => {
    const tracker = new Map<string, { text: string; at: number }>();
    expect(shouldAcceptWrongGuess(tracker, "p1", "새옹지마", 1_000)).toBe(true);
    // 쿨다운 내 연타 차단
    expect(shouldAcceptWrongGuess(tracker, "p1", "동문서답", 1_000 + WRONG_COOLDOWN_MS - 1)).toBe(false);
    // 쿨다운 지나도 직전 동일 오답 차단
    expect(shouldAcceptWrongGuess(tracker, "p1", "새옹지마", 1_000 + WRONG_COOLDOWN_MS + 100)).toBe(false);
    // 쿨다운 지나고 다른 오답은 허용
    expect(shouldAcceptWrongGuess(tracker, "p1", "동문서답", 1_000 + WRONG_COOLDOWN_MS + 100)).toBe(true);
  });

  it("말풍선은 TTL 만료 및 다음 문제 전환 시 즉시 사라진다", () => {
    let s = createQuizRoomState("p1");
    s = quizRoomReducer(s, { type: "presence", members: [member("p1", 1), member("p2", 2)], now: 100 });
    const start = buildQuizStart(s, 1_000, 10, "normal", () => 0.2);
    expect(start).not.toBeNull();
    if (!start) return;
    const playing = advanceQuizGame(start.game, 1_000 + COUNTDOWN_MS);
    s = quizRoomReducer(s, { type: "event", event: { type: "state", playerId: "p1", game: playing }, now: 4_000 });

    // 오답 말풍선 수신
    s = quizRoomReducer(s, {
      type: "event",
      event: { type: "wrong", playerId: "p1", game: playing.game, questionIndex: 0, byId: "p2", text: "오답", at: 4_500 },
      now: 4_500,
    });
    expect(s.bubbles["p2"]?.text).toBe("오답");

    // TTL 지나면 만료
    s = quizRoomReducer(s, { type: "tick", now: 4_500 + WRONG_TTL_MS + 10 });
    expect(s.bubbles["p2"]).toBeUndefined();

    // 다시 말풍선 띄운 뒤 다음 문제로 전환되면 즉시 초기화
    s = quizRoomReducer(s, {
      type: "event",
      event: { type: "wrong", playerId: "p1", game: playing.game, questionIndex: 0, byId: "p2", text: "오답2", at: 6_000 },
      now: 6_000,
    });
    const toReveal = advanceQuizGame(playing, playing.questionStartedAt + QUESTION_MS);
    const q1 = advanceQuizGame(toReveal, toReveal.revealStartedAt! + REVEAL_MULTI_MS);
    s = quizRoomReducer(s, { type: "event", event: { type: "state", playerId: "p1", game: q1 }, now: 6_100 });
    expect(s.bubbles).toEqual({});
  });
});

import { COUNTDOWN_MS as CD_MS, submitAnswer, type QuizGame } from "./engine";
import {
  HOST_GONE_GRACE_MS,
  isNewerGame,
  latestQuizGame,
  newQuizMemberIds,
  nextQuizGameNumber,
  quizRoomPhase,
  type QuizRoomState,
} from "./room";

const twoPlayers = [member("p1", 1), member("p2", 2)];

/** p1(방장)이 만든 판을 카운트다운 → 첫 문제 상태로 */
const hostGame = (now = 1_000): QuizGame => {
  let host = createQuizRoomState("p1");
  host = quizRoomReducer(host, { type: "presence", members: twoPlayers, now });
  const start = buildQuizStart(host, now, 10, "normal", () => 0.3);
  if (!start) throw new Error("start 생성 실패");
  return start.game;
};

const guestWith = (game: QuizGame | null, now = 1_000, meId = "p2"): QuizRoomState => {
  let s = createQuizRoomState(meId);
  s = quizRoomReducer(s, { type: "presence", members: twoPlayers, now });
  if (game) s = quizRoomReducer(s, { type: "event", event: { type: "start", playerId: "p1", game, sentAt: now }, now });
  return s;
};

describe("방장 위조 차단", () => {
  it("비방장이 보낸 start 는 game.hostId 를 방장으로 적어도 버린다", () => {
    const s = guestWith(null);
    const forged = { ...hostGame(), hostId: "p1" };
    const next = quizRoomReducer(s, { type: "event", event: { type: "start", playerId: "p2x", game: forged, sentAt: 1_000 }, now: 1_000 });
    expect(next.game).toBeNull();
  });

  it("방장 playerId 로 왔어도 game.hostId 가 방장이 아니면 버린다", () => {
    const s = guestWith(null);
    const forged = { ...hostGame(), hostId: "p2" };
    const next = quizRoomReducer(s, { type: "event", event: { type: "state", playerId: "p1", game: forged, sentAt: 1_000 }, now: 1_000 });
    expect(next.game).toBeNull();
  });

  it("방장이 보내고 game.hostId 도 방장이면 받는다", () => {
    const s = guestWith(hostGame());
    expect(s.game?.hostId).toBe("p1");
  });
});

describe("시계 오프셋(sentAt 기반)", () => {
  it("start 는 수신 시각 - sentAt 으로 오프셋을 잡는다", () => {
    let s = guestWith(null);
    s = quizRoomReducer(s, { type: "event", event: { type: "start", playerId: "p1", game: hostGame(1_000), sentAt: 1_000 }, now: 91_000 });
    // 시계 차이 90초도 그대로 반영된다(60초 상한 없음)
    expect(s.clockOffset).toBe(90_000);
  });

  it("같은 문제·같은 phase 에서 버전만 오른 state 는 오프셋을 경과 시간만큼 튀게 하지 않는다", () => {
    const g0 = hostGame(1_000);
    const q0 = advanceQuizGame(g0, 1_000 + CD_MS);
    let s = guestWith(null);
    s = quizRoomReducer(s, { type: "event", event: { type: "state", playerId: "p1", game: q0, sentAt: q0.questionStartedAt }, now: q0.questionStartedAt + 50 });
    expect(s.clockOffset).toBe(50);
    // 문제 시작 9초 뒤 이탈 처리로 버전만 오른 state
    const bumped = { ...q0, version: q0.version + 1 };
    const at = q0.questionStartedAt + 9_000;
    s = quizRoomReducer(s, { type: "event", event: { type: "state", playerId: "p1", game: bumped, sentAt: at }, now: at + 50 });
    expect(s.clockOffset).toBe(50);
  });

  it("sentAt 이 없는 구버전 state 는 이전 오프셋을 유지한다", () => {
    const g0 = hostGame(1_000);
    let s = guestWith(g0, 1_000);
    s = quizRoomReducer(s, { type: "event", event: { type: "state", playerId: "p1", game: { ...g0, version: 2 } }, now: 30_000 });
    expect(s.clockOffset).toBe(0);
  });

  it("sentAt 이 없는 구버전 start 는 카운트다운 시작 시각으로 추정한다", () => {
    let s = guestWith(null);
    const g0 = hostGame(1_000);
    s = quizRoomReducer(s, { type: "event", event: { type: "start", playerId: "p1", game: g0 }, now: 1_200 });
    expect(s.clockOffset).toBe(1_200 - (g0.startedAt - CD_MS));
  });

  it("내가 방장이면 오프셋은 0", () => {
    let host = createQuizRoomState("p1");
    host = quizRoomReducer(host, { type: "presence", members: twoPlayers, now: 1_000 });
    host = quizRoomReducer(host, { type: "event", event: { type: "start", playerId: "p1", game: hostGame(), sentAt: 0 }, now: 5_000 });
    expect(host.clockOffset).toBe(0);
  });
});

describe("판 번호와 isNewerGame", () => {
  it("판 번호는 단조 증가하며 Date.now() 기반이다", () => {
    expect(nextQuizGameNumber(null, 1_700_000_000_000)).toBe(1_700_000_000_000);
    expect(nextQuizGameNumber(1_700_000_000_000, 1_600_000_000_000)).toBe(1_700_000_000_001);
  });

  it("buildQuizStart 는 now 기반 판 번호를 쓰고 start 에 sentAt 을 싣는다", () => {
    const now = 1_700_000_000_000;
    let host = createQuizRoomState("p1");
    host = quizRoomReducer(host, { type: "presence", members: twoPlayers, now });
    const start = buildQuizStart(host, now, 10);
    expect(start?.game.game).toBe(now);
    expect(start?.sentAt).toBe(now);
  });

  it("방장이 새로고침(상태 초기화) 후 5초 안에 돌아와 새 판을 시작해도 참가자가 받는다", () => {
    const t0 = 1_700_000_000_000;
    let host = createQuizRoomState("p1");
    host = quizRoomReducer(host, { type: "presence", members: twoPlayers, now: t0 });
    const first = buildQuizStart(host, t0, 10, "normal", () => 0.1);
    if (!first) throw new Error("start 실패");
    let guest = guestWith(null, t0);
    guest = quizRoomReducer(guest, { type: "event", event: first, now: t0 });
    expect(guest.game?.game).toBe(t0);

    // 새로고침: 방장 상태가 비어 있음
    const t1 = t0 + 60_000;
    let refreshed = createQuizRoomState("p1");
    refreshed = quizRoomReducer(refreshed, { type: "presence", members: twoPlayers, now: t1 });
    const second = buildQuizStart(refreshed, t1, 10, "normal", () => 0.2);
    if (!second) throw new Error("start 실패");
    guest = quizRoomReducer(guest, { type: "event", event: second, now: t1 });
    expect(guest.game?.game).toBe(t1);
    expect(guest.game?.questions).toEqual(second.game.questions);
  });

  it("큰 판 번호(Date.now)도 프로토콜 왕복 후 그대로 받는다", async () => {
    const { parseQuizEvent } = await import("./protocol");
    const now = 1_700_000_000_000;
    let host = createQuizRoomState("p1");
    host = quizRoomReducer(host, { type: "presence", members: twoPlayers, now });
    const start = buildQuizStart(host, now, 10);
    expect(parseQuizEvent(JSON.parse(JSON.stringify(start)))).toEqual(start);
  });

  it("순서가 뒤바뀐·중복 state 는 버린다", () => {
    const g = hostGame();
    expect(isNewerGame(null, g)).toBe(true);
    expect(isNewerGame(g, g)).toBe(false);
    expect(isNewerGame({ ...g, version: 3 }, { ...g, version: 2 })).toBe(false);
    expect(isNewerGame(g, { ...g, version: g.version + 1 })).toBe(true);
    expect(isNewerGame({ ...g, game: 5, version: 9 }, { ...g, game: 4, version: 20 })).toBe(false);
    expect(isNewerGame({ ...g, game: 4, version: 9 }, { ...g, game: 5, version: 1 })).toBe(true);
  });
});

describe("방장 측 게임 병합(wrongCount 유실 방지)", () => {
  it("오답 → 같은 버전 state 재수신 → 정답 순서에서 wrongCount 를 지킨다", () => {
    const q0 = advanceQuizGame(hostGame(1_000), 1_000 + CD_MS);
    const word = q0.questions[0].word;
    let ref: QuizGame = q0;
    const wrong = submitAnswer(ref, { playerId: "p2", questionIndex: 0, text: "오답오답" }, q0.questionStartedAt + 1_000);
    if (wrong.kind !== "wrong") throw new Error("wrong 이어야 함");
    ref = wrong.game;
    // 말풍선 dispatch 등으로 리렌더 → 리듀서의 (증가 전) 같은 버전 game 이 들어온다
    ref = latestQuizGame(ref, q0);
    expect(ref.players.find((p) => p.id === "p2")?.wrongCount).toBe(1);
    const ok = submitAnswer(ref, { playerId: "p2", questionIndex: 0, text: word }, q0.questionStartedAt + 2_000);
    if (ok.kind !== "correct") throw new Error("correct 이어야 함");
    expect(ok.game.players.find((p) => p.id === "p2")?.wrongCount).toBe(1);
  });

  it("더 새 판·버전이면 들어온 쪽을 쓴다", () => {
    const g = hostGame();
    const newer = { ...g, version: g.version + 1 };
    expect(latestQuizGame(g, newer)).toBe(newer);
    expect(latestQuizGame(null, g)).toBe(g);
    expect(latestQuizGame(g, null)).toBe(g);
  });
});

describe("방장 이탈·리매치·새 멤버", () => {
  it("방장이 5초 넘게 사라지면 hostLeft, 그 안에 돌아오면 유지", () => {
    const g = hostGame();
    let s = guestWith(g, 1_000);
    s = quizRoomReducer(s, { type: "presence", members: [member("p2", 2)], now: 2_000 });
    s = quizRoomReducer(s, { type: "tick", now: 2_000 + HOST_GONE_GRACE_MS - 1 });
    expect(quizRoomPhase(s)).toBe("playing");
    s = quizRoomReducer(s, { type: "presence", members: twoPlayers, now: 6_000 });
    s = quizRoomReducer(s, { type: "tick", now: 20_000 });
    expect(quizRoomPhase(s)).toBe("playing");
    s = quizRoomReducer(s, { type: "presence", members: [member("p2", 2)], now: 21_000 });
    s = quizRoomReducer(s, { type: "tick", now: 21_000 + HOST_GONE_GRACE_MS });
    expect(quizRoomPhase(s)).toBe("hostLeft");
  });

  it("리매치 요청은 끝난 판에서만, 같은 사람은 한 번만 기록한다", () => {
    const g = hostGame();
    let host = guestWith(null, 1_000, "p1");
    host = quizRoomReducer(host, { type: "event", event: { type: "start", playerId: "p1", game: g, sentAt: 1_000 }, now: 1_000 });
    const req = { type: "rematch" as const, playerId: "p2", game: g.game };
    expect(quizRoomReducer(host, { type: "event", event: req, now: 2_000 }).rematchAskedBy).toEqual([]);
    const done = { ...g, version: 9, phase: "finished" as const, endedAt: 5_000 };
    host = quizRoomReducer(host, { type: "event", event: { type: "state", playerId: "p1", game: done, sentAt: 5_000 }, now: 5_000 });
    host = quizRoomReducer(host, { type: "event", event: req, now: 6_000 });
    host = quizRoomReducer(host, { type: "event", event: req, now: 6_100 });
    expect(host.rematchAskedBy).toEqual(["p2"]);
    expect(quizRoomReducer(host, { type: "event", event: { ...req, game: g.game - 1 }, now: 6_200 }).rematchAskedBy).toEqual(["p2"]);
  });

  it("newQuizMemberIds 는 새로 들어온 사람만 돌려준다", () => {
    expect(newQuizMemberIds(["p1"], twoPlayers)).toEqual(["p2"]);
    expect(newQuizMemberIds(["p1", "p2"], twoPlayers)).toEqual([]);
  });
});

describe("방장 문제 수 공유(settings)", () => {
  it("방장이 보낸 문제 수만 반영한다", () => {
    let s = guestWith(null);
    s = quizRoomReducer(s, { type: "event", event: { type: "settings", playerId: "p2", count: 30 }, now: 1 });
    expect(s.hostCount).toBeNull();
    s = quizRoomReducer(s, { type: "event", event: { type: "settings", playerId: "p1", count: 20 }, now: 2 });
    expect(s.hostCount).toBe(20);
  });
});

describe("분류 팩 공유·출제", () => {
  const hostRoom = () =>
    quizRoomReducer(createQuizRoomState("p1"), {
      type: "presence",
      members: [
        { playerId: "p1", nickname: "준기", ready: false, round: 0, character: "mieum", joinedAt: 1 },
        { playerId: "p2", nickname: "민수", ready: false, round: 0, character: "ieung", joinedAt: 2 },
      ],
      now: 10,
    });

  it("방장 settings 의 팩을 받고, 팩이 없는 구버전 settings 는 팩을 건드리지 않는다", () => {
    let s = quizRoomReducer(createQuizRoomState("p2"), {
      type: "presence",
      members: [
        { playerId: "p1", nickname: "준기", ready: false, round: 0, character: "mieum", joinedAt: 1 },
        { playerId: "p2", nickname: "민수", ready: false, round: 0, character: "ieung", joinedAt: 2 },
      ],
      now: 10,
    });
    expect(s.hostPack).toBeNull();
    s = quizRoomReducer(s, { type: "event", event: { type: "settings", playerId: "p1", count: 10, pack: "kbs" }, now: 11 });
    expect(s.hostPack).toBe("kbs");
    expect(s.hostCount).toBe(10);
    s = quizRoomReducer(s, { type: "event", event: { type: "settings", playerId: "p1", count: 20 }, now: 12 });
    expect(s.hostCount).toBe(20);
    expect(s.hostPack).toBe("kbs");
  });

  it("buildQuizStart 는 고른 팩에서 내고 판에 팩을 기록한다", () => {
    const start = buildQuizStart(hostRoom(), 1_000, 10, "normal", () => 0.4, "basic");
    expect(start?.game.pack).toBe("basic");
    expect(start?.game.questions.every((q) => q.hanja.length === 4)).toBe(true);
  });
});
