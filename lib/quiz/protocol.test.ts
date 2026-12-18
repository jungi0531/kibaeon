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
