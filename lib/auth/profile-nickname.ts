/**
 * 로그인 사용자 닉네임 규칙과 예시 닉네임 (순수).
 * 구글 실명·이메일은 닉네임으로 쓰지 않는다. 사용자가 직접 정한 값만 profiles.nickname 에 저장한다.
 * DB 제약(supabase/migrations/20261220000000_nickname_setup.sql)과 같은 규칙이다:
 *   2~12자, 앞뒤 공백 없음, 한글(완성형)·영문·숫자·밑줄(_)만.
 * 게스트 닉네임 규칙(lib/duel/identity.ts, 1~12자·띄어쓰기 허용)은 그대로 둔다.
 */

export const PROFILE_NICKNAME_MIN = 2;
export const PROFILE_NICKNAME_MAX = 12;

const ALLOWED = /^[가-힣a-zA-Z0-9_]+$/;

export type NicknameCheck = { ok: true; nickname: string } | { ok: false; error: string };

const fail = (error: string): NicknameCheck => ({ ok: false, error });

/** 입력값 → 앞뒤 공백을 뗀 닉네임 또는 한국어 오류 문구 */
export const validateProfileNickname = (input: string): NicknameCheck => {
  const nickname = input.trim();
  if (!nickname) return fail("닉네임을 적어 주세요.");
  if (/\s/.test(nickname)) return fail("띄어쓰기 없이 적어 주세요.");
  const length = Array.from(nickname).length;
  if (length < PROFILE_NICKNAME_MIN) return fail(`${PROFILE_NICKNAME_MIN}자 이상으로 정해 주세요.`);
  if (length > PROFILE_NICKNAME_MAX) return fail(`${PROFILE_NICKNAME_MAX}자까지 쓸 수 있어요.`);
  if (!ALLOWED.test(nickname)) return fail("한글·영문·숫자·밑줄(_)만 쓸 수 있어요.");
  return { ok: true, nickname };
};

/** 저장된 값 검사: 이미 다듬어진(앞뒤 공백 없는) 값만 통과 */
export const isValidProfileNickname = (value: string): boolean => {
  const check = validateProfileNickname(value);
  return check.ok && check.nickname === value;
};

/** 예시 닉네임에 쓰는 키보드 낱말 (가장 긴 낱말 + 세 자리 숫자도 12자 안) */
export const NICKNAME_WORDS = [
  "키캡",
  "딸깍",
  "딸깍왕",
  "타닥",
  "스페이스",
  "엔터키",
  "자판",
  "탭키",
  "쉬프트",
  "타자왕",
  "백스페이스",
  "청축",
  "갈축",
  "키보드",
] as const;

/** [0,1) 밖·NaN 이 와도 안전한 정수 뽑기 */
const pick = (rand: () => number, size: number): number => {
  const r = rand();
  const safe = Number.isFinite(r) ? Math.min(Math.max(r, 0), 1 - Number.EPSILON) : 0;
  return Math.floor(safe * size);
};

/** 키보드 낱말 + 1~999 숫자. 예: 키캡123, 타닥42, 엔터키99 */
export const randomNickname = (rand: () => number = Math.random): string => {
  const word = NICKNAME_WORDS[pick(rand, NICKNAME_WORDS.length)];
  const digits = pick(rand, 999) + 1;
  return `${word}${digits}`;
};

/** 닉네임 고유 인덱스 이름 (supabase/migrations/20261222000000_unique_profile_nickname.sql) */
export const NICKNAME_UNIQUE_INDEX = "profiles_nickname_normalized_key";

const NICKNAME_TAKEN = "이미 쓰는 닉네임이에요. 다른 이름을 골라 주세요.";
const SAVE_FAILED = "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.";

/**
 * 닉네임 저장 오류(Supabase/Postgres) → 한국어 문구.
 * 고유 제약 위반(23505, 또는 메시지에 닉네임 고유 인덱스 이름)이면 "이미 쓰는 닉네임", 그 밖은 일반 문구.
 */
export const nicknameSaveError = (error: unknown): string => {
  if (!error || typeof error !== "object") return SAVE_FAILED;
  const code = "code" in error ? error.code : undefined;
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  if (code === "23505" || message.includes(NICKNAME_UNIQUE_INDEX)) return NICKNAME_TAKEN;
  return SAVE_FAILED;
};
