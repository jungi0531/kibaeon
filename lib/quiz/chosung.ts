/**
 * 한글 초성 추출 및 시간 기반 초성 힌트·점수 계산(순수 함수).
 */

const CHOSUNG_LIST = [
  "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ",
  "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
] as const;

const HANGUL_BASE = 0xac00;
const HANGUL_END = 0xd7a3;
const CHOSUNG_SPAN = 588; // 21 * 28

/** 시간 경과(ms)에 따라 앞에서부터 초성 1글자씩 공개되는 시점 */
export const HINT_STEPS_MS = [5_000, 8_000, 11_000, 13_000] as const;

/** 문자열의 각 글자에서 한글 초성을 추출한다. 한글 음절이 아니면 그대로 유지 */
export const extractChosung = (text: string): string[] =>
  Array.from(text).map((ch) => {
    const code = ch.charCodeAt(0);
    if (code < HANGUL_BASE || code > HANGUL_END) return ch;
    return CHOSUNG_LIST[Math.floor((code - HANGUL_BASE) / CHOSUNG_SPAN)] ?? ch;
  });

/** 경과 시간(ms)에 따라 공개된 초성 글자 수 (0~4) */
export const revealedHintCount = (elapsedMs: number): number => {
  let count = 0;
  for (const step of HINT_STEPS_MS) {
    if (elapsedMs >= step) count += 1;
  }
  return count;
};

/** 문제 표시용 4칸 초성 힌트 슬롯 (미공개는 "□") */
export const hintSlots = (word: string, elapsedMs: number): string[] => {
  const chosung = extractChosung(word);
  const shown = revealedHintCount(elapsedMs);
  return chosung.map((ch, i) => (i < shown ? ch : "□"));
};

/** 정답 점수: 첫 초성 힌트 공개(5초) 전이면 +2점, 공개 후면 +1점 */
export const scoreForAnswer = (elapsedMs: number): 1 | 2 => (elapsedMs < HINT_STEPS_MS[0] ? 2 : 1);
