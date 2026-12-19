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

/** 시작 최소 인원: 방장 혼자서도 시작할 수 있다 */
export const QUIZ_MIN_START_PLAYERS = 1;
/**
 * 경기 중 이탈 종료 기준(여럿이 시작한 판에만 적용): 남은 인원이 이보다 적으면 경기를 끝낸다.
 * 혼자 시작한 판(로스터 1명)은 이 규칙을 적용하지 않는다.
 */
export const QUIZ_MIN_ACTIVE_PLAYERS = 2;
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
