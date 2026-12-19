import { describe, expect, it } from "vitest";
import { COUNTDOWN_MS, QUESTION_MS, advanceQuizGame, createQuizGame, submitAnswer, type QuizGame } from "./engine";
import { isImeComposingKey, isResidualCommit, quizEnterAction, quizInputKey, quizInputMode } from "./input";

const QS = [
  { word: "고진감래", meaning: "m" },
  { word: "일석이조", meaning: "m" },
];

const playing = (ids: readonly string[]): QuizGame =>
  advanceQuizGame(
    createQuizGame({
      game: 7,
      hostId: ids[0],
      roster: ids.map((id) => ({ id, nickname: id, character: "mieum" })),
      questions: QS,
      now: 0,
    }),
    COUNTDOWN_MS,
  );

describe("입력 모드", () => {
  it("출제 중 answer, 카운트다운·종료 idle", () => {
    const g = playing(["a"]);
    expect(quizInputMode(g)).toBe("answer");
    expect(quizInputMode({ ...g, phase: "countdown" })).toBe("idle");
    expect(quizInputMode({ ...g, phase: "finished" })).toBe("idle");
  });

  it("혼자 판 reveal: 정답 뒤 skip, 시간 초과 뒤 copy / 여럿 판 reveal: idle", () => {
    const g = playing(["a"]);
    const solved = submitAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 1_000);
    if (solved.kind !== "correct") throw new Error("정답이어야 함");
    expect(quizInputMode(solved.game)).toBe("skip");
    expect(quizInputMode(advanceQuizGame(g, g.questionStartedAt + QUESTION_MS))).toBe("copy");
    const multi = playing(["a", "b"]);
    expect(quizInputMode(advanceQuizGame(multi, multi.questionStartedAt + QUESTION_MS))).toBe("idle");
  });

  it("입력 키는 판·문제·단계(출제/공개)마다 바뀐다", () => {
    const g = playing(["a"]);
    expect(quizInputKey(g)).toBe("7-0:q");
    expect(quizInputKey({ ...g, phase: "countdown" })).toBe("7-0:q");
    expect(quizInputKey({ ...g, phase: "reveal" })).toBe("7-0:r");
    expect(quizInputKey({ ...g, questionIndex: 1 })).toBe("7-1:q");
  });
});

describe("IME 조합 중 Enter 차단", () => {
  it("조합 플래그·isComposing·keyCode 229 중 하나라도 있으면 조합 중", () => {
    expect(isImeComposingKey({ composing: false, isComposing: false, keyCode: 13 })).toBe(false);
    expect(isImeComposingKey({ composing: true, isComposing: false, keyCode: 13 })).toBe(true);
    expect(isImeComposingKey({ composing: false, isComposing: true, keyCode: 13 })).toBe(true);
    expect(isImeComposingKey({ composing: false, isComposing: false, keyCode: 229 })).toBe(true);
  });
});

describe("Enter 동작", () => {
  it("answer: 글자가 있으면 제출, 비었으면 무시", () => {
    expect(quizEnterAction("answer", "고진감래")).toBe("submit");
    expect(quizEnterAction("answer", "   ")).toBe("none");
  });

  it("skip: 빈 입력에서만 넘기기", () => {
    expect(quizEnterAction("skip", "")).toBe("skip");
    expect(quizEnterAction("skip", "  ")).toBe("skip");
    expect(quizEnterAction("skip", "고")).toBe("none");
  });

  it("copy: 글자가 있으면 따라 치기 제출", () => {
    expect(quizEnterAction("copy", "고진감래")).toBe("copy");
    expect(quizEnterAction("copy", "")).toBe("none");
  });

  it("idle: 아무것도 안 한다", () => {
    expect(quizEnterAction("idle", "고진감래")).toBe("none");
    expect(quizEnterAction("idle", "")).toBe("none");
  });
});

describe("제출 직후 IME 잔여 글자", () => {
  it("방금 제출한 글의 마지막 한 글자가 빈 칸에 다시 들어오면 잔여로 본다", () => {
    expect(isResidualCommit("고진감래", "래")).toBe(true);
    expect(isResidualCommit("고진감래", "고")).toBe(false);
    expect(isResidualCommit("고진감래", "감래")).toBe(false);
    expect(isResidualCommit("고진감래", "")).toBe(false);
    expect(isResidualCommit(null, "래")).toBe(false);
  });
});
