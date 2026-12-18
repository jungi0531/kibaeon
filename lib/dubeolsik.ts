/**
 * 두벌식 자판: 영문 상태로 친 로마자를 한글로 바꾼다(한영키 실수 보여 주기용, 순수).
 * - Shift: Q W E R T → ㅃ ㅉ ㄸ ㄲ ㅆ, O P → ㅒ ㅖ. 다른 대문자는 소문자와 같다.
 * - 겹모음(ㅘ ㅙ ㅚ ㅝ ㅞ ㅟ ㅢ)·겹받침(ㄳ ㄵ ㄶ ㄺ ㄻ ㄼ ㄽ ㄾ ㄿ ㅀ ㅄ)을 묶고,
 *   받침 뒤에 모음이 오면 받침(겹받침이면 뒷자음)이 다음 글자 첫소리로 옮겨 간다("ekfrl" → "달기").
 * - 음절이 못 된 자모는 호환용 자모(ㄱ, ㅏ)로 남고, 로마자가 아닌 글자는 그대로 지나간다.
 */
import { CHO, commonPrefixLength, isCompatJamo, isHangulSyllable, JONG, JUNG, SYLLABLE_BASE, toJamo } from "./hangul";

const CONSONANT_KEYS: Record<string, string> = {
  r: "ㄱ", R: "ㄲ", s: "ㄴ", e: "ㄷ", E: "ㄸ", f: "ㄹ", a: "ㅁ", q: "ㅂ", Q: "ㅃ",
  t: "ㅅ", T: "ㅆ", d: "ㅇ", w: "ㅈ", W: "ㅉ", c: "ㅊ", z: "ㅋ", x: "ㅌ", v: "ㅍ", g: "ㅎ",
};

const VOWEL_KEYS: Record<string, string> = {
  k: "ㅏ", o: "ㅐ", O: "ㅒ", i: "ㅑ", j: "ㅓ", p: "ㅔ", P: "ㅖ", u: "ㅕ",
  h: "ㅗ", y: "ㅛ", n: "ㅜ", b: "ㅠ", m: "ㅡ", l: "ㅣ",
};

const COMPOUND_VOWEL: Record<string, string> = {
  ㅗㅏ: "ㅘ", ㅗㅐ: "ㅙ", ㅗㅣ: "ㅚ", ㅜㅓ: "ㅝ", ㅜㅔ: "ㅞ", ㅜㅣ: "ㅟ", ㅡㅣ: "ㅢ",
};

const COMPOUND_FINAL: Record<string, string> = {
  ㄱㅅ: "ㄳ", ㄴㅈ: "ㄵ", ㄴㅎ: "ㄶ", ㄹㄱ: "ㄺ", ㄹㅁ: "ㄻ", ㄹㅂ: "ㄼ",
  ㄹㅅ: "ㄽ", ㄹㅌ: "ㄾ", ㄹㅍ: "ㄿ", ㄹㅎ: "ㅀ", ㅂㅅ: "ㅄ",
};

/** 겹받침 → [남는 받침, 다음 글자로 옮겨 갈 자음] */
const SPLIT_FINAL: Record<string, [string, string]> = Object.fromEntries(
  Object.entries(COMPOUND_FINAL).map(([pair, final]) => [final, [pair[0], pair[1]]]),
);

const keyOf = (ch: string): { consonant?: string; vowel?: string } => {
  const exact = CONSONANT_KEYS[ch] ?? VOWEL_KEYS[ch];
  const key = exact ? ch : ch.toLowerCase();
  return { consonant: CONSONANT_KEYS[key], vowel: VOWEL_KEYS[key] };
};

interface Block {
  cho: string | null;
  jung: string | null;
  jong: string | null;
}

const EMPTY: Block = { cho: null, jung: null, jong: null };

const render = ({ cho, jung, jong }: Block): string => {
  if (cho && jung) {
    const code = SYLLABLE_BASE + (CHO.indexOf(cho) * JUNG.length + JUNG.indexOf(jung)) * JONG.length + JONG.indexOf(jong ?? "");
    return String.fromCodePoint(code);
  }
  return (cho ?? "") + (jung ?? "") + (jong ?? "");
};

const canBeFinal = (consonant: string): boolean => JONG.includes(consonant);

/** 자음 하나를 넣는다. [끝난 글자, 조합 중인 글자] */
const addConsonant = (b: Block, c: string): [string, Block] => {
  if (b.cho && b.jung && !b.jong && canBeFinal(c)) return ["", { ...b, jong: c }];
  const compound = b.jong ? COMPOUND_FINAL[b.jong + c] : undefined;
  if (compound) return ["", { ...b, jong: compound }];
  return [render(b), { ...EMPTY, cho: c }];
};

/** 모음 하나를 넣는다. 받침이 있으면 받침을 다음 글자로 옮긴다 */
const addVowel = (b: Block, v: string): [string, Block] => {
  if (b.jong) {
    const split = SPLIT_FINAL[b.jong];
    const [stay, move] = split ?? [null, b.jong];
    return [render({ ...b, jong: stay }), { cho: move, jung: v, jong: null }];
  }
  if (b.jung) {
    const compound = COMPOUND_VOWEL[b.jung + v];
    if (compound) return ["", { ...b, jung: compound }];
    return [render(b), { ...EMPTY, jung: v }];
  }
  if (b.cho) return ["", { ...b, jung: v }];
  return ["", { ...EMPTY, jung: v }];
};

export const qwertyToHangul = (latin: string): string => {
  let out = "";
  let block = EMPTY;
  for (const ch of latin) {
    const { consonant, vowel } = keyOf(ch);
    let done: string;
    if (consonant) [done, block] = addConsonant(block, consonant);
    else if (vowel) [done, block] = addVowel(block, vowel);
    else {
      done = render(block) + ch;
      block = EMPTY;
    }
    out += done;
  }
  return out + render(block);
};

const LATIN_RUN = /^[A-Za-z]{2,}$/;
/** 바꾼 글자 중 완성 음절이 이 비율 이상이어야 한다 */
const MIN_SYLLABLE_RATIO = 2 / 3;
/** 목표와 앞부분 자모가 이만큼은 같아야 한다(무관한 영어 단어 거르기) */
const MIN_PREFIX_JAMO = 2;

/**
 * 한영키 실수로 보이는지(보수적으로): 로마자만 두 글자 이상이고, 두벌식으로 바꾸면 대부분 완성 음절이며(끝 홑자모 하나는 봐 줌),
 * 바꾼 결과가 목표(한글)와 앞부분 자모가 맞는다.
 */
export const looksLikeHanYeongSlip = (latinRun: string, expectedHangul: string): boolean => {
  if (!LATIN_RUN.test(latinRun)) return false;
  if (!Array.from(expectedHangul).some(isHangulSyllable)) return false;
  const all = Array.from(qwertyToHangul(latinRun));
  // 끝의 홑자모 하나는 아직 치는 중이던 글자라 비율에서 뺀다
  const converted = all.length > 1 && isCompatJamo(all[all.length - 1]) ? all.slice(0, -1) : all;
  const syllables = converted.filter(isHangulSyllable).length;
  if (syllables === 0 || syllables / converted.length < MIN_SYLLABLE_RATIO) return false;
  return commonPrefixLength(toJamo(converted.join("")), toJamo(expectedHangul)) >= MIN_PREFIX_JAMO;
};
