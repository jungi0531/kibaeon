import { describe, expect, it } from "vitest";
import { COUNTDOWN_MS, QUESTION_MS, advanceQuizGame, createQuizGame, submitAnswer, type QuizGame } from "./engine";
import {
  isCountdownInputKey,
  isImeComposingKey,
  isResidualCommit,
  quizEnterAction,
  quizInputKey,
  quizInputMode,
  quizInputPlaceholder,
  quizInputValue,
  isStaleCommit,
} from "./input";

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

  it("입력 키는 판·문제·단계(카운트다운/출제/공개)마다 바뀐다 — 카운트다운 중 친 글자는 첫 문제로 넘어가지 않는다", () => {
    const g = playing(["a"]);
    expect(quizInputKey(g)).toBe("7-0:q");
    expect(quizInputKey({ ...g, phase: "countdown" })).toBe("7-0:c");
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

describe("카운트다운 → 첫 문제: 카운트다운 중 친 글자 정리", () => {
  it("카운트다운 키 판별", () => {
    expect(isCountdownInputKey("7-0:c")).toBe(true);
    expect(isCountdownInputKey("7-0:q")).toBe(false);
    expect(isCountdownInputKey("7-0:r")).toBe(false);
    expect(isCountdownInputKey(null)).toBe(false);
  });
  it("같은 단계 글은 그대로 보임", () => {
    expect(quizInputValue({ draft: { key: "7-0:q", text: "고진" }, inputKey: "7-0:q", composingKey: null })).toBe("고진");
  });
  it("카운트다운 글은 출제가 되면 비움", () => {
    expect(quizInputValue({ draft: { key: "7-0:c", text: "ㅁㄴ" }, inputKey: "7-0:q", composingKey: null })).toBe("");
  });
  it("카운트다운에 시작한 조합이 아직 이어지면 IME 를 깨지 않게 조합이 끝날 때까지 그대로 둠", () => {
    expect(quizInputValue({ draft: { key: "7-0:c", text: "안" }, inputKey: "7-0:q", composingKey: "7-0:c" })).toBe("안");
  });
  it("출제 → 공개 전환은 기존대로 바로 비움(조합 중이어도)", () => {
    expect(quizInputValue({ draft: { key: "7-0:q", text: "고" }, inputKey: "7-0:r", composingKey: "7-0:q" })).toBe("");
  });
  it("조합 키와 글 키가 다르면 비움(순서 뒤바뀜)", () => {
    expect(quizInputValue({ draft: { key: "6-0:c", text: "안" }, inputKey: "7-0:q", composingKey: "7-0:c" })).toBe("");
  });
});

describe("늦게 끝난 이전 단계 조합의 잔여 입력 버리기", () => {
  it("버릴 게 없으면 그대로", () => {
    expect(isStaleCommit(null, "가")).toBe(false);
  });
  it("한 글자 잔여(출제 → 공개 때 남은 마지막 글자)는 버림", () => {
    expect(isStaleCommit("고", "고")).toBe(true);
    expect(isStaleCommit("고진감", "래")).toBe(true);
  });
  it("카운트다운 글 전체가 확정되어 다시 들어오면 버림", () => {
    expect(isStaleCommit("안녕", "안녕")).toBe(true);
  });
  it("새로 친 다른 여러 글자는 버리지 않음", () => {
    expect(isStaleCommit("안녕", "고진")).toBe(false);
  });
});

describe("퀴즈 입력창 안내 문구", () => {
  it("카운트다운: 데스크톱은 곧 시작, 터치 기기는 탭해서 키보드 열기(20자 이하)", () => {
    expect(quizInputPlaceholder("idle", "countdown", false)).toBe("곧 시작해요…");
    const coarse = quizInputPlaceholder("idle", "countdown", true);
    expect(coarse).toBe("탭해서 키보드를 미리 열어 두세요");
    expect(Array.from(coarse).length).toBeLessThanOrEqual(20);
  });
  it("모드별 문구는 기존 그대로", () => {
    expect(quizInputPlaceholder("answer", "question", true)).toBe("사자성어 4글자 입력 후 Enter");
    expect(quizInputPlaceholder("copy", "reveal", false)).toBe("정답을 따라 치고 Enter");
    expect(quizInputPlaceholder("skip", "reveal", false)).toBe("빈 칸에서 Enter 누르면 다음");
    expect(quizInputPlaceholder("idle", "reveal", true)).toBe("다음 문제 준비 중…");
  });
});
