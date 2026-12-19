/**
 * 벽 뚫기 입력 ↔ 문(선택지) 판정(순수).
 * - 조준: 입력을 두벌식 자모(lib/hangul.ts toJamo)로 나눠 각 문 표기의 자모 앞부분과 비교한다.
 *   조합 중 받침이 앞 글자에 붙어 있어도(갯 → 개수) 자모로는 앞부분이 같아 후보로 남는다.
 * - 확정: 입력(앞뒤 공백 무시)이 어느 문 표기와 정확히 같으면 그 순간 확정한다(조합 중이어도).
 *   데이터 불변식(한 벽 안에서 어떤 선택지도 다른 선택지의 글자·자모 접두어가 아님) 덕분에 다른 문을 치는 도중에 잘못 확정되지 않는다.
 * - 어느 문과도 맞지 않는 중간 오타는 벌하지 않는다(dead 는 표시용).
 */
import { commonPrefixLength, toJamo } from "@/lib/hangul";

export interface DoorMatch {
  /** 이 문 표기 자모 중 맞게 친 비율(0~1). 후보가 아니면 0 */
  progress: number;
  /** 아직 이 문으로 갈 수 있음 */
  isCandidate: boolean;
  /** 정확히 같음 */
  complete: boolean;
}

export interface DoorsMatch {
  doors: DoorMatch[];
  /** 후보가 하나로 좁혀졌으면 그 문 번호 */
  aimedIndex: number | null;
  /** 입력과 정확히 같은 문 번호 */
  exactIndex: number | null;
  /** 입력이 있는데 어느 문과도 맞지 않음 */
  dead: boolean;
}

export const matchDoors = (input: string, options: readonly string[]): DoorsMatch => {
  const typed = input.trim();
  if (!typed) {
    return {
      doors: options.map(() => ({ progress: 0, isCandidate: true, complete: false })),
      aimedIndex: null,
      exactIndex: null,
      dead: false,
    };
  }
  const typedJamo = toJamo(typed);
  const doors = options.map((option): DoorMatch => {
    const optionJamo = toJamo(option);
    const isCandidate =
      typedJamo.length <= optionJamo.length && commonPrefixLength(typedJamo, optionJamo) === typedJamo.length;
    return {
      progress: isCandidate && optionJamo.length > 0 ? typedJamo.length / optionJamo.length : 0,
      isCandidate,
      complete: option === typed,
    };
  });
  const candidates = doors.flatMap((d, i) => (d.isCandidate ? [i] : []));
  const exact = options.indexOf(typed);
  return {
    doors,
    aimedIndex: candidates.length === 1 ? candidates[0] : null,
    exactIndex: exact >= 0 ? exact : null,
    dead: options.length > 0 && candidates.length === 0,
  };
};

export interface Attempt {
  kind: "pass" | "crash";
  index: number;
  text: string;
}

/** 입력이 어느 문과 정확히 같으면 통과(바른 문)·충돌(틀린 문), 아니면 null */
export const resolveAttempt = (input: string, options: readonly string[], answer: string): Attempt | null => {
  const typed = input.trim();
  if (!typed) return null;
  const index = options.indexOf(typed);
  if (index < 0) return null;
  return { kind: typed === answer ? "pass" : "crash", index, text: typed };
};
