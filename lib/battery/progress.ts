/**
 * 입력 중 자모 진행률과 목표 고르기(순수). 아레나에서 캐릭터를 목표 쪽으로 조금씩 움직이는 데만 쓴다(판정 아님).
 *
 * - 입력·단어를 lib/hangul.ts 의 toJamo 로 두벌식 키 입력 순서의 호환 자모 배열로 펴서 비교한다.
 *   그래서 조합 중 받침이 다음 글자 초성으로 넘어가는 도깨비불(ㄱ → 거 → 검 → 거미)에도 한 타마다 오른다.
 * - 유니코드 분해 정규화(NFD)는 쓰지 않는다(조합 중 상태와 호환 자모를 친 순서로 다루지 못한다).
 *   대신 입력·단어를 NFC 로 합쳐, NFD(자모 분리)로 들어온 문자열도 완성형으로 바꾼 뒤 편다.
 */
import { commonPrefixLength, toJamo } from "@/lib/hangul";

/** 입력이 이 단어를 치는 중이면 자모 진행률(0 초과 1 이하), 아니면 0 */
export const jamoProgress = (input: string, word: string): number => {
  const typed = toJamo(input.normalize("NFC").trim());
  const target = toJamo(word.normalize("NFC"));
  if (typed.length === 0 || target.length === 0 || typed.length > target.length) return 0;
  return commonPrefixLength(typed, target) === typed.length ? typed.length / target.length : 0;
};

/** 입력이 자모 접두로 맞는 단어들(순서 유지) */
export const candidateWords = (input: string, words: readonly string[]): string[] => words.filter((w) => jamoProgress(input, w) > 0);

/**
 * 캐릭터가 향할 단어. 후보가 하나로 좁혀질 때만 정하고, 정한 뒤에는 입력이 그 단어에서 벗어나기 전까지 유지한다
 * (지운 입력으로 후보가 다시 늘어도 좌우로 튀지 않게).
 */
export const lockTarget = (locked: string | null, input: string, words: readonly string[]): string | null => {
  if (locked !== null && words.includes(locked) && jamoProgress(input, locked) > 0) return locked;
  const candidates = candidateWords(input, words);
  return candidates.length === 1 ? candidates[0] : null;
};
