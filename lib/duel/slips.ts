/**
 * 오타 명장면: 입력 스냅숏(값, 조합 중?, 목표)을 차례로 넣어 "확실한" 오타만 모으는 작은 리듀서(순수).
 *
 * IME 조합 중간 상태(받침 이동 달→닭→달기, 겹받침, 쌍자음, 덜 친 끝 글자)는 절대 잡지 않도록 보수적으로 판정한다.
 * - 조합 중인 스냅숏은 판정하지 않는다(값만 기억).
 * - (a) 띄어쓰기로 확정된 단어가 같은 자리의 목표 단어와 다르면 "word". 띄어쓰기가 어긋나 단어 위치가 안 맞으면 판정하지 않는다.
 * - (b) 그 단어가 로마자이고 두벌식으로 바꾸면 목표가 되면 "hanyeong"(바꾼 글자를 함께).
 * - (c) 조합 중이 아닐 때 끝 글자들이 지워졌고(지금 값이 직전 값의 앞부분), 지운 글자 중 틀린 글자가 있으면 "erased".
 *   목표 글자의 조합 중간 상태(안녀 → 안)는 틀린 글자로 보지 않는다. 이어서 지우는 동안은 한 번만.
 * 저장 문자열은 제어 문자를 빼고 SLIP_TEXT_MAX 자까지만. DB·콘솔·오류 보고로는 보내지 않는다.
 */
import { looksLikeHanYeongSlip, qwertyToHangul } from "@/lib/dubeolsik";
import { isPartialOf } from "@/lib/practice";

export type SlipKind = "hanyeong" | "word" | "erased";
export const SLIP_KINDS: readonly SlipKind[] = ["hanyeong", "word", "erased"];

export interface Slip {
  kind: SlipKind;
  /** 실제로 친 글자 */
  typed: string;
  /** 치려던 글자 */
  expected: string;
  /** 한영 실수: typed 를 두벌식으로 바꾼 글자 */
  converted?: string;
  /** 잡힌 시각(같은 순위면 먼저 것) */
  at: number;
}

/** 상대에게 보내는 모양: 시각은 빼고, 없으면 none */
export type SharedSlip = { kind: "none" } | Omit<Slip, "at">;

export const SLIP_TEXT_MAX = 24;
/** 한 판에 모아 둘 최대 개수(넘치면 순위가 낮은 것부터 버린다) */
const MAX_SLIPS = 32;

export interface SlipTracker {
  prevValue: string;
  prevComposing: boolean;
  /** 이미 판정한 확정 단어 수 */
  judgedWords: number;
  /** 방금 오타를 지우는 중(계속 지우는 동안 다시 잡지 않음) */
  erasing: boolean;
  slips: Slip[];
}

export interface InputSnapshot {
  value: string;
  composing: boolean;
  target: string;
  now: number;
}

export const createSlipTracker = (): SlipTracker => ({ prevValue: "", prevComposing: false, judgedWords: 0, erasing: false, slips: [] });

/** 제어·서식 문자(줄바꿈, 방향 바꾸기 등)를 뺀다 */
export const stripUnsafeChars = (text: string): string => text.replace(/[\p{Cc}\p{Cf}]/gu, "");

/** 제어·서식 문자를 빼고 앞뒤 공백을 지운 뒤 SLIP_TEXT_MAX 자까지 */
export const cleanSlipText = (text: string): string =>
  Array.from(stripUnsafeChars(text).trim()).slice(0, SLIP_TEXT_MAX).join("").trim();

// ---------------------------------------------------------------------------
// 순위

const KIND_ORDER: Record<SlipKind, number> = { hanyeong: 0, word: 1, erased: 2 };

/** 한영 → 긴 틀린 단어 → 지운 글자. 같으면 먼저 것. 음수면 a 가 앞 */
const compareSlips = (a: Slip, b: Slip): number => {
  const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  if (byKind !== 0) return byKind;
  if (a.kind === "word") {
    const byLength = Array.from(b.typed).length - Array.from(a.typed).length;
    if (byLength !== 0) return byLength;
  }
  return a.at - b.at;
};

export const rankSlips = (slips: readonly Slip[]): Slip | null =>
  slips.reduce<Slip | null>((best, s) => (best === null || compareSlips(s, best) < 0 ? s : best), null);

/** 이번 시리즈의 판(라운드 번호들)에서 모은 오타 중 하나 */
export const bestSeriesSlip = (byRound: ReadonlyMap<number, readonly Slip[]>, rounds: readonly number[]): Slip | null =>
  rankSlips(rounds.flatMap((r) => byRound.get(r) ?? []));

export const shareSlip = (slip: Slip | null): SharedSlip => {
  if (!slip) return { kind: "none" };
  const { kind, typed, expected, converted } = slip;
  return kind === "hanyeong" && converted !== undefined ? { kind, typed, expected, converted } : { kind, typed, expected };
};

// ---------------------------------------------------------------------------
// 판정

const chars = (s: string) => Array.from(s);

/** 글자 위치 i 에서 시작하는 목표 단어(공백 전까지). 단어 시작이 아니면 null */
const targetWordAt = (target: readonly string[], start: number): string | null => {
  if (start > target.length || (start > 0 && target[start - 1] !== " ")) return null;
  const end = target.indexOf(" ", start);
  return target.slice(start, end < 0 ? undefined : end).join("");
};

const makeSlip = (typed: string, expected: string, at: number, plain: "word" | "erased"): Slip | null => {
  if (looksLikeHanYeongSlip(typed, expected)) {
    return { kind: "hanyeong", typed: cleanSlipText(typed), expected: cleanSlipText(expected), converted: cleanSlipText(qwertyToHangul(typed)), at };
  }
  const t = cleanSlipText(typed);
  const e = cleanSlipText(expected);
  return t && e && t !== e ? { kind: plain, typed: t, expected: e, at } : null;
};

const addSlip = (slips: Slip[], slip: Slip | null): Slip[] => {
  if (!slip || slips.some((s) => s.typed === slip.typed && s.expected === slip.expected)) return slips;
  const next = [...slips, slip];
  return next.length > MAX_SLIPS ? [...next].sort(compareSlips).slice(0, MAX_SLIPS) : next;
};

/** 띄어쓰기로 확정된 단어들(마지막 조각은 아직 치는 중) */
const committedWords = (value: string): string[] => value.split(" ").slice(0, -1);

/** (a)(b) 새로 확정된 단어 판정. 단어 시작 위치가 목표와 같을 때만 */
const judgeWords = (t: SlipTracker, value: string, target: readonly string[], now: number): SlipTracker => {
  const words = committedWords(value);
  let slips = t.slips;
  let offset = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (i >= t.judgedWords && word !== "") {
      const expected = targetWordAt(target, offset);
      if (expected !== null && expected !== "" && word !== expected) slips = addSlip(slips, makeSlip(word, expected, now, "word"));
    }
    offset += chars(word).length + 1;
  }
  return { ...t, slips, judgedWords: Math.max(t.judgedWords, words.length) };
};

/** 지운 글자(start 부터 끝까지) 중 확실히 틀린 글자가 있는지. 목표의 조합 중간 상태는 틀림이 아니다 */
const erasedWrong = (prev: readonly string[], start: number, target: readonly string[]): boolean =>
  prev.slice(start).some((ch, k) => {
    const i = start + k;
    if (ch === target[i]) return false;
    return i >= target.length || !isPartialOf(ch, target.slice(i).join(""));
  });

/** (c) 지운 틀린 글자: 그 단어 처음부터 지우기 전 끝까지 → 같은 자리의 목표 단어 */
const judgeErase = (t: SlipTracker, value: string, target: readonly string[], now: number): Slip | null => {
  const prev = chars(t.prevValue);
  const start = chars(value).length;
  if (!erasedWrong(prev, start, target)) return null;
  const wordStart = prev.lastIndexOf(" ", start - 1) + 1;
  const expected = targetWordAt(target, wordStart);
  if (!expected) return null;
  return makeSlip(prev.slice(wordStart).join("").trim(), expected, now, "erased");
};

export const feedSlip = (t: SlipTracker, snap: InputSnapshot): SlipTracker => {
  const { value, composing, now } = snap;
  const remember = (next: SlipTracker): SlipTracker => ({ ...next, prevValue: value, prevComposing: composing });
  if (composing) return remember(t);

  const target = chars(snap.target);
  const valueWords = committedWords(value).length;
  const shrunk = value.length < t.prevValue.length && t.prevValue.startsWith(value);
  // 앞이 공백·연속 공백이면 단어 자리를 믿을 수 없으니 단어 판정은 쉰다(지운 글자 판정은 그대로)
  const wordsAligned = !value.startsWith(" ") && !value.includes("  ");

  let next: SlipTracker = { ...t, judgedWords: Math.min(t.judgedWords, valueWords) };
  if (shrunk) {
    if (!t.prevComposing && !t.erasing) {
      const slip = judgeErase(t, value, target, now);
      if (slip) next = { ...next, slips: addSlip(next.slips, slip), erasing: true };
    }
  } else if (value !== t.prevValue) {
    next = { ...next, erasing: false };
  }
  if (wordsAligned) next = judgeWords(next, value, target, now);
  else next = { ...next, judgedWords: valueWords };
  return remember(next);
};
