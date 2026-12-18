/**
 * 사자성어 단어 퀴즈전 설정·상수.
 */

export const QUIZ_QUESTION_COUNTS = [10, 20, 30] as const;
export type QuizQuestionCount = (typeof QUIZ_QUESTION_COUNTS)[number];
export const DEFAULT_QUIZ_COUNT: QuizQuestionCount = 10;

export const isQuizQuestionCount = (v: unknown): v is QuizQuestionCount =>
  v === 10 || v === 20 || v === 30;

/** URL ?count= 파라미터 파싱. 유효하지 않으면 기본 10문제 */
export const parseQuizCountParam = (raw: string | string[] | null | undefined): QuizQuestionCount => {
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (!first) return DEFAULT_QUIZ_COUNT;
  const n = Number(first);
  return isQuizQuestionCount(n) ? n : DEFAULT_QUIZ_COUNT;
};

export const serializeQuizCountParam = (count: QuizQuestionCount): string => String(count);

export const QUIZ_MIN_PLAYERS = 2;
export const QUIZ_MAX_PLAYERS = 4;

export const COUNTDOWN_MS = 3_000;
export const QUESTION_MS = 15_000;
/** 정답 공개 비대칭 페이싱: 정답자 있음 ~2.0초, 시간 초과 ~2.5초 */
export const REVEAL_SOLVED_MS = 2_000;
export const REVEAL_TIMEOUT_MS = 2_500;
/** 3박자 연출: 잠깐 멈춤(100ms) → 4글자 키캡 릴레이(각 85ms) */
export const REVEAL_HOLD_MS = 100;
export const REVEAL_STEP_MS = 85;

/** 오답 말풍선 방어 상수 */
export const WRONG_COOLDOWN_MS = 350;
export const WRONG_TTL_MS = 1_400;
export const WRONG_MAX_CHARS = 9;

/** '못 맞힌 문제만 다시 풀기' 활성화 최소 개수 */
export const MIN_MISSED_REMATCH = 3;
