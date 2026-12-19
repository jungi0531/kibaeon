/**
 * 한글 초성 추출 및 시간 기반 2단계 힌트(초성 → 글자)·점수 계산(순수 함수).
 */

const CHOSUNG_LIST = [
  "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ",
  "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
] as const;

const HANGUL_BASE = 0xac00;
const HANGUL_END = 0xd7a3;
const CHOSUNG_SPAN = 588; // 21 * 28

/** 1단계: 앞에서부터 초성 1글자씩 공개되는 시점(2.5초 간격) */
export const CHOSUNG_HINT_STEPS_MS = [5_000, 7_500, 10_000, 12_500] as const;
/** 2단계: 앞에서부터 전체 음절 1글자씩 공개되는 시점(1.5초 간격). 4번째 글자는 열지 않는다 */
export const CHAR_HINT_STEPS_MS = [15_000, 16_500, 18_000] as const;
/** 초성 단계 별칭(이전 이름) */
export const HINT_STEPS_MS = CHOSUNG_HINT_STEPS_MS;

const countPassed = (steps: readonly number[], elapsedMs: number): number =>
  steps.reduce((count, step) => (elapsedMs >= step ? count + 1 : count), 0);

/** 문자열의 각 글자에서 한글 초성을 추출한다. 한글 음절이 아니면 그대로 유지 */
export const extractChosung = (text: string): string[] =>
  Array.from(text).map((ch) => {
    const code = ch.charCodeAt(0);
    if (code < HANGUL_BASE || code > HANGUL_END) return ch;
    return CHOSUNG_LIST[Math.floor((code - HANGUL_BASE) / CHOSUNG_SPAN)] ?? ch;
  });

/** 경과 시간(ms)에 따라 공개된 초성 글자 수 (0~4) */
export const revealedChosungCount = (elapsedMs: number): number => countPassed(CHOSUNG_HINT_STEPS_MS, elapsedMs);

/** revealedChosungCount 의 이전 이름 */
export const revealedHintCount = revealedChosungCount;

/** 경과 시간(ms)에 따라 전체 음절이 공개된 글자 수 (0~3) */
export const revealedCharCount = (elapsedMs: number): number => countPassed(CHAR_HINT_STEPS_MS, elapsedMs);

export type HintSlotKind = "hidden" | "chosung" | "char";
export interface HintSlot {
  char: string;
  kind: HintSlotKind;
}

/** 문제 표시용 힌트 슬롯: 숨김(□) / 초성 / 전체 음절 */
export const hintSlotsDetailed = (word: string, elapsedMs: number): HintSlot[] => {
  const chars = Array.from(word);
  const chosung = extractChosung(word);
  const chosungShown = revealedChosungCount(elapsedMs);
  const charShown = revealedCharCount(elapsedMs);
  return chars.map((ch, i) => {
    if (i < charShown) return { char: ch, kind: "char" };
    if (i < chosungShown) return { char: chosung[i] ?? ch, kind: "chosung" };
    return { char: "□", kind: "hidden" };
  });
};

/** 문제 표시용 4칸 힌트 글자(미공개는 "□") */
export const hintSlots = (word: string, elapsedMs: number): string[] =>
  hintSlotsDetailed(word, elapsedMs).map((slot) => slot.char);

export type AnswerScore = 1 | 2 | 3;

/** 정답 점수: 초성 전(5초 미만) 3점, 글자 힌트 전(15초 미만) 2점, 그 뒤 1점 */
export const scoreForAnswer = (elapsedMs: number): AnswerScore => {
  if (elapsedMs < CHOSUNG_HINT_STEPS_MS[0]) return 3;
  if (elapsedMs < CHAR_HINT_STEPS_MS[0]) return 2;
  return 1;
};

export interface HintTier {
  score: AnswerScore;
  label: string;
  kind: "none" | "chosung" | "char";
}

const TIERS: Readonly<Record<AnswerScore, HintTier>> = {
  3: { score: 3, label: "노힌트 +3점", kind: "none" },
  2: { score: 2, label: "초성 힌트 +2점", kind: "chosung" },
  1: { score: 1, label: "글자 힌트 +1점", kind: "char" },
};

/** 지금 맞히면 받을 점수와 그 단계 이름 */
export const hintTier = (elapsedMs: number): HintTier => TIERS[scoreForAnswer(elapsedMs)];
