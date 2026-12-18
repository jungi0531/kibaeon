/**
 * 입력창 ↔ 카드 단어 일치(로컬 하이라이트, 순수).
 * 확정된 앞부분은 글자 그대로 비교하고, 조합 중인 마지막 글자는 두벌식 자모 단위로 비교한다(lib/hangul.ts).
 * 예) "삭" 은 '사과' 를 치는 도중(ㄱ 이 아직 앞 글자 받침에 붙어 있음)이라 '사과' 와 일치한다.
 */
import { charToJamo, commonPrefixLength, toJamo } from "@/lib/hangul";

export interface WordMatch {
  /** 앞에서부터 확실히 맞은 글자 수(강조할 글자) */
  chars: number;
  /** 다음 글자를 조합 중이라 자모 일부만 맞음 */
  partial: boolean;
  /** 단어 전체와 정확히 같음 */
  complete: boolean;
}

/** 입력이 이 단어를 치는 중이면 일치 정보, 아니면 null */
export const matchWord = (input: string, word: string): WordMatch | null => {
  const typed = input.trim();
  if (!typed || !word) return null;
  if (word.startsWith(typed)) {
    const chars = Array.from(typed).length;
    return { chars, partial: false, complete: typed === word };
  }
  const typedJamo = toJamo(typed);
  const wordJamo = toJamo(word);
  if (commonPrefixLength(typedJamo, wordJamo) !== typedJamo.length) return null;
  // 자모가 모두 덮인 단어 글자 수
  let covered = 0;
  let used = 0;
  for (const ch of Array.from(word)) {
    used += charToJamo(ch).length;
    if (used > typedJamo.length) break;
    covered += 1;
  }
  return { chars: covered, partial: covered < Array.from(word).length, complete: false };
};

/** 보이는 단어 중 입력과 정확히 같은 것(앞뒤 공백 무시) */
export const exactTarget = (input: string, words: readonly string[]): string | null => {
  const typed = input.trim();
  if (!typed) return null;
  return words.find((w) => w === typed) ?? null;
};

/** 제출할 단어: 조합이 끝났고(조합 중이면 절대 안 됨) 보이는 단어와 정확히 같을 때만 */
export const submitTarget = (input: string, composing: boolean, words: readonly string[]): string | null =>
  composing ? null : exactTarget(input, words);

/**
 * keydown 의 Enter 로 제출할지. 조합 중(브라우저의 isComposing, keyCode 229, composition 이벤트로 기억한 상태 중 하나라도)이면
 * IME 가 마지막 글자를 확정하게 두고 제출하지 않는다(확정되면 compositionend 에서 다시 판정)
 */
export const enterSubmits = ({
  key,
  nativeComposing,
  keyCode,
  composing,
}: {
  key: string;
  nativeComposing: boolean;
  keyCode: number;
  composing: boolean;
}): boolean => key === "Enter" && !nativeComposing && keyCode !== 229 && !composing;
