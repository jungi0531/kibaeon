import { describe, expect, it } from "vitest";
import { parseQuizEvent, quizChannelName } from "./protocol";

describe("퀴즈 프로토콜 직렬화·검증", () => {
  it("채널 이름은 quiz:{code} 형식", () => {
    expect(quizChannelName("AB12CD")).toBe("quiz:AB12CD");
  });

  it("유효한 guess·wrong·rematch·sync 이벤트를 파싱한다", () => {
    expect(parseQuizEvent({ type: "guess", playerId: "p1", game: 1, questionIndex: 0, text: "고진감래" })).toEqual({
      type: "guess",
      playerId: "p1",
      game: 1,
      questionIndex: 0,
      text: "고진감래",
    });
    expect(parseQuizEvent({ type: "wrong", playerId: "p1", game: 1, questionIndex: 0, byId: "p2", text: "오답", at: 1000 })).toEqual({
      type: "wrong",
      playerId: "p1",
      game: 1,
      questionIndex: 0,
      byId: "p2",
      text: "오답",
      at: 1000,
    });
    expect(parseQuizEvent({ type: "rematch", playerId: "p2", game: 1, mode: "missed" })).toEqual({
      type: "rematch",
      playerId: "p2",
      game: 1,
      mode: "missed",
    });
    expect(parseQuizEvent({ type: "sync", playerId: "p2" })).toEqual({ type: "sync", playerId: "p2" });
  });

  it("손상되거나 알 수 없는 이벤트는 null 반환", () => {
    expect(parseQuizEvent(null)).toBeNull();
    expect(parseQuizEvent({ type: "unknown", playerId: "p1" })).toBeNull();
    expect(parseQuizEvent({ type: "guess", playerId: "p1", game: -1, questionIndex: 0, text: "a" })).toBeNull();
    expect(parseQuizEvent({ type: "guess", playerId: "", game: 1, questionIndex: 0, text: "a" })).toBeNull();
  });
});

import { createQuizGame } from "./engine";

describe("start/state 왕복 파싱", () => {
  const game = createQuizGame({
    game: 1_700_000_000_000,
    hostId: "p1",
    roster: [
      { id: "p1", nickname: "준기", character: "mieum" },
      { id: "p2", nickname: "민수", character: "ieung" },
    ],
    questions: [{ index: 0, word: "고진감래", meaning: "고생 끝에 즐거움이 찾아옴" }],
    now: 1_000,
  });

  it("start·state 이벤트를 JSON 왕복 후 그대로 복원한다", () => {
    for (const type of ["start", "state"] as const) {
      const event = { type, playerId: "p1", game, sentAt: 1_234 };
      expect(parseQuizEvent(JSON.parse(JSON.stringify(event)))).toEqual(event);
    }
  });

  it("sentAt 이 없는 구버전 이벤트도 받되 sentAt 은 비운다", () => {
    expect(parseQuizEvent({ type: "state", playerId: "p1", game })).toEqual({ type: "state", playerId: "p1", game });
  });

  it("sentAt 이 숫자가 아니거나 game 이 손상되면 버린다", () => {
    expect(parseQuizEvent({ type: "state", playerId: "p1", game, sentAt: "x" })).toBeNull();
    expect(parseQuizEvent({ type: "state", playerId: "p1", game: { ...game, players: [{ id: "p1" }] }, sentAt: 1 })).toBeNull();
  });

  it("settings 이벤트는 유효한 문제 수 프리셋만 받는다", () => {
    expect(parseQuizEvent({ type: "settings", playerId: "p1", count: 20 })).toEqual({ type: "settings", playerId: "p1", count: 20 });
    expect(parseQuizEvent({ type: "settings", playerId: "p1", count: 15 })).toBeNull();
  });
});
