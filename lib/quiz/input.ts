/**
 * 단어 퀴즈전 입력창 판정(순수 함수).
 * 훅(use-quiz-input)은 이 함수들을 불러 Enter·IME 이벤트를 어떻게 처리할지만 정한다.
 */
import { isRevealCopyToContinue, isSoloQuizGame, type QuizGame } from "./engine";

/**
 * 입력창 모드
 * - answer: 문제 출제 중, Enter = 답 제출
 * - skip: 혼자 판 정답 공개 중, 빈 칸 Enter = 다음 문제
 * - copy: 혼자 판 시간 초과, Enter = 정답 따라 치기 제출
 * - idle: 카운트다운·여럿 판 정답 공개·종료(Enter 무시)
 */
export type QuizInputMode = "idle" | "answer" | "skip" | "copy";

export const quizInputMode = (game: QuizGame): QuizInputMode => {
  if (game.phase === "question") return "answer";
  if (game.phase !== "reveal" || !isSoloQuizGame(game)) return "idle";
  return isRevealCopyToContinue(game) ? "copy" : "skip";
};

/** 입력값을 묶는 키: 판·문제·단계(출제/공개)가 바뀌면 입력칸을 비운다. 카운트다운은 출제와 같은 칸 */
export const quizInputKey = (game: Pick<QuizGame, "game" | "questionIndex" | "phase">): string =>
  game.game + "-" + game.questionIndex + ":" + (game.phase === "reveal" ? "r" : "q");

/** 한글 IME 조합 중 키 입력인지(조합 이벤트 플래그·isComposing·keyCode 229 중 하나라도) */
export const isImeComposingKey = (e: { composing: boolean; isComposing: boolean; keyCode: number }): boolean =>
  e.composing || e.isComposing || e.keyCode === 229;

export type QuizEnterAction = "none" | "submit" | "skip" | "copy";

/** 조합이 끝난 Enter 를 모드·입력값에 따라 무엇으로 처리할지 */
export const quizEnterAction = (mode: QuizInputMode, value: string): QuizEnterAction => {
  const filled = value.trim().length > 0;
  if (mode === "answer") return filled ? "submit" : "none";
  if (mode === "copy") return filled ? "copy" : "none";
  if (mode === "skip") return filled ? "none" : "skip";
  return "none";
};

/**
 * 제출 직후 비운 입력칸에 IME 가 조합 중이던 마지막 글자를 다시 넣는 현상(잔여 commit)인지.
 * 방금 제출한 글의 마지막 한 글자만 들어온 경우로 본다.
 */
export const isResidualCommit = (submitted: string | null, next: string): boolean => {
  if (submitted === null || next.length === 0) return false;
  return Array.from(next).length === 1 && submitted.endsWith(next);
};
