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

/**
 * 입력값을 묶는 키: 판·문제·단계(카운트다운/출제/공개)가 바뀌면 입력칸을 비운다.
 * 카운트다운은 따로 둔다: 모바일에서 키보드를 미리 열며 친 글자가 첫 문제 답칸으로 넘어가지 않게.
 */
export const quizInputKey = (game: Pick<QuizGame, "game" | "questionIndex" | "phase">): string =>
  game.game + "-" + game.questionIndex + ":" + (game.phase === "reveal" ? "r" : game.phase === "countdown" ? "c" : "q");

/** 카운트다운 단계의 입력 키인지 */
export const isCountdownInputKey = (key: string | null): boolean => key !== null && key.endsWith(":c");

/**
 * 입력창에 보일 값. 단계가 바뀌면 비우되, 카운트다운에 시작한 조합이 아직 이어지는 중이면
 * IME 를 깨지 않게 조합이 끝날 때까지 그대로 둔다(끝나면 훅이 비운다). 출제 → 공개는 기존대로 바로 비운다.
 */
export const quizInputValue = ({
  draft,
  inputKey,
  composingKey,
}: {
  draft: { key: string; text: string };
  inputKey: string;
  /** 지금 이어지는 조합이 시작된 단계 키(조합 중이 아니면 null) */
  composingKey: string | null;
}): string => {
  if (draft.key === inputKey) return draft.text;
  return isCountdownInputKey(draft.key) && composingKey === draft.key ? draft.text : "";
};

/**
 * 이전 단계에서 늦게 끝난 조합이 남긴 입력인지(버릴 글). dropped: 그 조합이 끝날 때 입력창 값.
 * 한 글자 잔여(출제 → 공개), 또는 카운트다운 글 전체가 같은 값으로 다시 들어온 경우.
 */
export const isStaleCommit = (dropped: string | null, next: string): boolean =>
  dropped !== null && (Array.from(next).length <= 1 || next === dropped);

/** 입력창 안내 문구. coarse: 터치 기기(pointer: coarse) — 390px 에서 잘리지 않게 짧게 */
export const quizInputPlaceholder = (mode: QuizInputMode, phase: QuizGame["phase"], coarse: boolean): string => {
  if (mode === "answer") return "사자성어 4글자 입력 후 Enter";
  if (mode === "copy") return "정답을 따라 치고 Enter";
  if (mode === "skip") return "빈 칸에서 Enter 누르면 다음";
  if (phase !== "countdown") return "다음 문제 준비 중…";
  return coarse ? "탭해서 키보드를 미리 열어 두세요" : "곧 시작해요…";
};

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
