/**
 * 사자성어 단어 퀴즈전 설정·상수.
 */
import type { IdiomPack } from "@/lib/words/idioms";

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

/** 사자성어 분류 팩(lib/words/idioms 의 IdiomPack 과 같은 값) */
export const QUIZ_PACKS = ["all", "kbs", "basic"] as const satisfies readonly IdiomPack[];
export type QuizPack = (typeof QUIZ_PACKS)[number];
export const DEFAULT_QUIZ_PACK: QuizPack = "all";

export interface QuizPackMeta {
  label: string;
  shortLabel: string;
  detail: string;
}

export const QUIZ_PACK_META: Readonly<Record<QuizPack, QuizPackMeta>> = {
  all: { label: "전체", shortLabel: "전체", detail: "입문부터 시험 빈출까지 골고루" },
  kbs: { label: "KBS 빈출", shortLabel: "KBS 빈출", detail: "한국어능력시험 핵심 성어" },
  basic: { label: "입문·기본", shortLabel: "입문·기본", detail: "일상·교양 필수 성어" },
};

export const isQuizPack = (v: unknown): v is QuizPack => v === "all" || v === "kbs" || v === "basic";

/** URL ?pack= 파라미터 파싱. 없거나 이상하면 전체(구버전 초대 링크 호환) */
export const parseQuizPackParam = (raw: string | string[] | null | undefined): QuizPack => {
  const first = Array.isArray(raw) ? raw[0] : raw;
  return isQuizPack(first) ? first : DEFAULT_QUIZ_PACK;
};

export const serializeQuizPackParam = (pack: QuizPack): string => pack;

/** 시작 최소 인원: 방장 혼자서도 시작할 수 있다 */
export const QUIZ_MIN_START_PLAYERS = 1;
/**
 * 경기 중 이탈 종료 기준(여럿이 시작한 판에만 적용): 남은 인원이 이보다 적으면 경기를 끝낸다.
 * 혼자 시작한 판(로스터 1명)은 이 규칙을 적용하지 않는다.
 */
export const QUIZ_MIN_ACTIVE_PLAYERS = 2;
export const QUIZ_MAX_PLAYERS = 4;

export const COUNTDOWN_MS = 3_000;
/** 문제당 제한 시간: 초성 4단계(5~12.5초) → 글자 3단계(15~18초) → 3초 입력 여유 */
export const QUESTION_MS = 21_000;
/** 2~4명 판: 정답·시간 초과 모두 3초 뒤 자동 진행 */
export const REVEAL_MULTI_MS = 3_000;
/** 혼자 판 정답: 4초 뒤 자동 진행(0.5초 뒤부터 직접 넘길 수 있다) */
export const REVEAL_SOLO_SOLVED_MS = 4_000;
/** 정답 공개 직후 넘기기·따라 치기 입력 잠금(급하게 누른 Enter 오작동 방지) */
export const REVEAL_SKIP_LOCK_MS = 500;
/** 3박자 연출: 잠깐 멈춤(100ms) → 4글자 키캡 릴레이(각 85ms) */
export const REVEAL_HOLD_MS = 100;
export const REVEAL_STEP_MS = 85;

/** 오답 말풍선 방어 상수 */
export const WRONG_COOLDOWN_MS = 350;
export const WRONG_TTL_MS = 1_400;
export const WRONG_MAX_CHARS = 9;

/** '못 맞힌 문제만 다시 풀기' 활성화 최소 개수 */
export const MIN_MISSED_REMATCH = 3;
