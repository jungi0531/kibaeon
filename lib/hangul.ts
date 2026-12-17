/**
 * 한글 자모(키 입력) 단위 유틸.
 *
 * 옛 PracticePage.tsx 의 getJasoCount 를 이식·보완했다.
 * - 옛 방식: 완성형 음절 = 초성+중성 2타, 종성 있으면 3타 / 그 외 문자 1타.
 * - 보완: 두벌식 실제 키 입력 기준으로 겹모음(ㅘ 등)·겹받침(ㄳ 등)을 2타로 센다.
 *   된소리(ㄲ 등)는 Shift+1키이므로 1타.
 */

const SYLLABLE_BASE = 0xac00;
const SYLLABLE_LAST = 0xd7a3;

const CHO = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const JUNG = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ"];
const JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

/** 겹자모 → 두벌식 키 입력 순서 */
const COMPOUND: Record<string, string[]> = {
  ㅘ: ["ㅗ", "ㅏ"], ㅙ: ["ㅗ", "ㅐ"], ㅚ: ["ㅗ", "ㅣ"],
  ㅝ: ["ㅜ", "ㅓ"], ㅞ: ["ㅜ", "ㅔ"], ㅟ: ["ㅜ", "ㅣ"], ㅢ: ["ㅡ", "ㅣ"],
  ㄳ: ["ㄱ", "ㅅ"], ㄵ: ["ㄴ", "ㅈ"], ㄶ: ["ㄴ", "ㅎ"], ㄺ: ["ㄹ", "ㄱ"],
  ㄻ: ["ㄹ", "ㅁ"], ㄼ: ["ㄹ", "ㅂ"], ㄽ: ["ㄹ", "ㅅ"], ㄾ: ["ㄹ", "ㅌ"],
  ㄿ: ["ㄹ", "ㅍ"], ㅀ: ["ㄹ", "ㅎ"], ㅄ: ["ㅂ", "ㅅ"],
};

const expand = (jamo: string): string[] => COMPOUND[jamo] ?? [jamo];

/** 완성형 한글 음절(가-힣)인지 */
export const isHangulSyllable = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return code >= SYLLABLE_BASE && code <= SYLLABLE_LAST;
};

/** 호환용 자모(ㄱ-ㅣ) 단독 문자인지 — 조합 중 미완성 글자 판별 보조용 */
export const isCompatJamo = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return code >= 0x3131 && code <= 0x3163;
};

/** 한 글자를 두벌식 키 입력 단위 자모 배열로 분해. 한글 외 문자는 그대로 1개. */
export const charToJamo = (char: string): string[] => {
  if (isHangulSyllable(char)) {
    const offset = (char.codePointAt(0) as number) - SYLLABLE_BASE;
    const cho = Math.floor(offset / (21 * 28));
    const jung = Math.floor((offset % (21 * 28)) / 28);
    const jong = offset % 28;
    return [CHO[cho], ...expand(JUNG[jung]), ...(jong ? expand(JONG[jong]) : [])];
  }
  if (isCompatJamo(char)) return expand(char);
  return [char];
};

/** 문자열 → 키 입력 단위 자모 배열 */
export const toJamo = (text: string): string[] => Array.from(text).flatMap(charToJamo);

/** 문자열의 키 입력(타) 수 */
export const countJamo = (text: string): number => toJamo(text).length;

/** 타수(타/분). 경과 시간이 0 이하이면 0. */
export const typingSpeed = (jamoCount: number, elapsedMs: number): number => {
  if (elapsedMs <= 0) return 0;
  return Math.round((jamoCount * 60000) / elapsedMs);
};

/**
 * 목표 문장 대비 입력의 자모 단위 비교.
 * 같은 위치의 자모가 일치하면 정답으로 센다.
 */
export const compareJamo = (target: string, typed: string) => {
  const t = toJamo(target);
  const y = toJamo(typed);
  let correct = 0;
  for (let i = 0; i < y.length && i < t.length; i++) {
    if (y[i] === t[i]) correct++;
  }
  return {
    targetJamo: t.length,
    typedJamo: y.length,
    correctJamo: correct,
    progress: t.length === 0 ? 0 : Math.min(1, y.length / t.length),
  };
};

/** 정확도(%) — 입력한 자모 중 맞은 비율. 입력이 없으면 100. */
export const accuracy = (correctJamo: number, typedJamo: number): number => {
  if (typedJamo <= 0) return 100;
  return Math.round((correctJamo / typedJamo) * 100);
};

/** 두 배열의 공통 접두부 길이 */
export const commonPrefixLength = <T>(a: readonly T[], b: readonly T[]): number => {
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a[i] === b[i]) i++;
  return i;
};
