/**
 * 퀴즈 화면 표시 헬퍼(순수 함수).
 */
import type { QuizQuestionRecord } from "./engine";
import { QUIZ_MIN_PLAYERS, isQuizQuestionCount, serializeQuizCountParam, type QuizQuestionCount } from "./config";

export const formatElapsedSec = (ms: number): string => (Math.max(0, ms) / 1000).toFixed(1) + "초";

/** 초대 링크. 문제 수(유효한 프리셋)를 주면 ?count= 로 싣는다 */
export const quizInviteUrl = (code: string, origin: string, count?: QuizQuestionCount): string => {
  const path = (origin ? origin.replace(/\/$/, "") : "") + "/quiz/" + code;
  return count !== undefined && isQuizQuestionCount(count) ? path + "?count=" + serializeQuizCountParam(count) : path;
};

/** 결과 화면 제목: 공동 우승이면 "A, B 우승!" */
export const quizWinnerHeadline = (winnerNames: readonly string[]): string =>
  winnerNames.length > 0 ? winnerNames.join(", ") + " 우승!" : "모두 수고했어요!";

export const quizWaitingHint = (count: number, isHost: boolean): string => {
  if (count < QUIZ_MIN_PLAYERS) return "친구가 1명 이상 들어오면 시작할 수 있어요.";
  return isHost ? "모두 모였어요! 시작 버튼을 눌러 게임을 시작해요." : "방장이 게임을 시작하길 기다리는 중…";
};

export type ReviewTab = "missed" | "all";

/** 복습 리스트 필터: missed = 내가 못 맞힌 문제(시간 초과 + 남이 맞힌 문제), all = 전체 */
export const filterReviewRecords = (
  records: readonly QuizQuestionRecord[],
  tab: ReviewTab,
  meId: string,
): QuizQuestionRecord[] => {
  if (tab === "all") return [...records];
  return records.filter((r) => r.solvedBy !== meId);
};
