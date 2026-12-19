/**
 * 퀴즈 화면 표시 헬퍼(순수 함수).
 */
import type { QuizGame, QuizQuestionRecord } from "./engine";
import { isQuizQuestionCount, serializeQuizCountParam, type QuizQuestionCount } from "./config";

/** /quiz 홈 제목·메타 설명: 혼자서도, 친구와도 */
export const QUIZ_HOME_TITLE = "단어 퀴즈전 (혼자 또는 2~4명)";
export const QUIZ_META_DESCRIPTION = "뜻을 보고 4글자 사자성어를 맞히는 실시간 타자 퀴즈. 혼자서도, 친구 2~4명과도 즐겨요.";

export const formatElapsedSec = (ms: number): string => (Math.max(0, ms) / 1000).toFixed(1) + "초";

/** 초대 링크. 문제 수(유효한 프리셋)를 주면 ?count= 로 싣는다 */
export const quizInviteUrl = (code: string, origin: string, count?: QuizQuestionCount): string => {
  const path = (origin ? origin.replace(/\/$/, "") : "") + "/quiz/" + code;
  return count !== undefined && isQuizQuestionCount(count) ? path + "?count=" + serializeQuizCountParam(count) : path;
};

/** 결과 화면 제목: 공동 우승이면 "A, B 우승!" */
export const quizWinnerHeadline = (winnerNames: readonly string[]): string =>
  winnerNames.length > 0 ? winnerNames.join(", ") + " 우승!" : "모두 수고했어요!";

/** 대기실 안내. 방장 혼자면 혼자서도 시작할 수 있다고 알려 준다 */
export const quizWaitingHint = (count: number, isHost: boolean): string => {
  if (count <= 0) return "방에 들어가는 중…";
  if (!isHost) return "방장이 게임을 시작하길 기다리는 중…";
  if (count === 1) return "혼자서도 바로 시작할 수 있어요. 친구를 초대하면 함께 할 수 있어요.";
  return "모두 모였어요! 시작 버튼을 눌러 게임을 시작해요.";
};

/** 방장 시작 버튼: 자리에 앉은 인원이 1명이면 혼자 시작 */
export const quizStartLabel = (seatedCount: number): string => (seatedCount <= 1 ? "혼자 시작하기" : "퀴즈 시작하기");

/** 정답 공개 줄: 혼자 판이면 이름 없이 "정답!" */
export const quizSolvedLabel = (solverName: string, solo: boolean): string => (solo ? "정답!" : solverName + " 정답!");

/** 시간 초과 줄 */
export const quizTimeoutLabel = (solo: boolean): string =>
  (solo ? "시간 초과예요" : "아무도 못 맞혔어요") + " · 다음 문제로 넘어가요";

/** 늦게 들어와 이번 판을 구경하는 사람에게 보여 줄 안내 */
export const QUIZ_SPECTATOR_NOTICE = "이번 판은 구경 중이에요. 다음 판부터 함께해요!";

/** 경기 화면 참가자 스트립 열 배치 */
export const quizPlayerGridClass = (playerCount: number): string => {
  if (playerCount <= 1) return "grid-cols-1 mx-auto w-full max-w-[12rem]";
  if (playerCount === 2) return "grid-cols-2";
  if (playerCount === 3) return "grid-cols-3";
  return "grid-cols-2 sm:grid-cols-4";
};

export interface QuizSoloSummary {
  playerId: string;
  total: number;
  correct: number;
  missed: number;
  score: number;
  noHintCount: number;
  avgElapsedMs: number | null;
}

/** 혼자 판 결과 요약: 맞힌 개수는 기록(records), 점수·노힌트는 내 플레이어 정보에서 */
export const quizSoloSummary = (game: Pick<QuizGame, "players" | "records" | "totalQuestions">): QuizSoloSummary | null => {
  const player = game.players[0];
  if (!player) return null;
  const solved = game.records.filter((r) => r.solvedBy === player.id);
  const correct = solved.length;
  const total = Math.max(game.totalQuestions, game.records.length);
  const elapsed = solved.reduce((sum, r) => sum + (r.elapsedMs ?? 0), 0);
  return {
    playerId: player.id,
    total,
    correct,
    missed: total - correct,
    score: player.score,
    noHintCount: player.noHintCount,
    avgElapsedMs: correct > 0 ? elapsed / correct : null,
  };
};

/** 혼자 판 결과 제목 */
export const quizSoloHeadline = ({ total, correct }: { total: number; correct: number }): string => {
  if (correct <= 0) return "아쉬워요! 다시 도전해 봐요";
  if (correct >= total) return total + "문제 모두 정답!";
  return total + "문제 중 " + correct + "문제 정답!";
};

/** 혼자 판 결과의 다시 하기: 그새 친구가 들어왔으면 다음 판은 함께 */
export const quizSoloRematchLabel = (seatedCount: number): string =>
  seatedCount >= 2 ? "친구와 함께 다시 하기" : "다시 도전하기";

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
