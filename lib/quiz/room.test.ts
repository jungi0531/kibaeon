import { describe, expect, it } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { COUNTDOWN_MS, QUESTION_MS, REVEAL_TIMEOUT_MS, advanceQuizGame } from "./engine";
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
      event: { type: "wrong", playerId: "p1", game: 1, questionIndex: 0, byId: "p2", text: "오답", at: 4_500 },
      now: 4_500,
    });
    expect(s.bubbles["p2"]?.text).toBe("오답");

    // TTL 지나면 만료
    s = quizRoomReducer(s, { type: "tick", now: 4_500 + WRONG_TTL_MS + 10 });
    expect(s.bubbles["p2"]).toBeUndefined();

    // 다시 말풍선 띄운 뒤 다음 문제로 전환되면 즉시 초기화
    s = quizRoomReducer(s, {
      type: "event",
      event: { type: "wrong", playerId: "p1", game: 1, questionIndex: 0, byId: "p2", text: "오답2", at: 6_000 },
      now: 6_000,
    });
    const toReveal = advanceQuizGame(playing, playing.questionStartedAt + QUESTION_MS);
    const q1 = advanceQuizGame(toReveal, toReveal.revealStartedAt! + REVEAL_TIMEOUT_MS);
    s = quizRoomReducer(s, { type: "event", event: { type: "state", playerId: "p1", game: q1 }, now: 6_100 });
    expect(s.bubbles).toEqual({});
  });
});
