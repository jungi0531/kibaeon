import { describe, expect, it } from "vitest";
import { QUESTION_MS } from "./config";
import {
  CHAR_HINT_STEPS_MS,
  CHOSUNG_HINT_STEPS_MS,
  HINT_STEPS_MS,
  extractChosung,
  hintSlots,
  hintSlotsDetailed,
  hintTier,
  revealedCharCount,
  revealedChosungCount,
  revealedHintCount,
  scoreForAnswer,
} from "./chosung";

describe("한글 초성 추출", () => {
  it("사자성어 4글자의 초성을 정확히 뽑는다", () => {
    expect(extractChosung("고진감래")).toEqual(["ㄱ", "ㅈ", "ㄱ", "ㄹ"]);
    expect(extractChosung("일석이조")).toEqual(["ㅇ", "ㅅ", "ㅇ", "ㅈ"]);
    expect(extractChosung("쌍벽")).toEqual(["ㅆ", "ㅂ"]);
    expect(extractChosung("까치")).toEqual(["ㄲ", "ㅊ"]);
  });

  it("한글 음절이 아닌 문자는 그대로 둔다", () => {
    expect(extractChosung("A1")).toEqual(["A", "1"]);
    expect(extractChosung("")).toEqual([]);
  });
});

describe("힌트 2단계 타임라인 (21초)", () => {
  it("초성은 5초부터 2.5초 간격, 글자는 15초부터 1.5초 간격으로 3글자까지", () => {
    expect(CHOSUNG_HINT_STEPS_MS).toEqual([5_000, 7_500, 10_000, 12_500]);
    expect(CHAR_HINT_STEPS_MS).toEqual([15_000, 16_500, 18_000]);
    expect(HINT_STEPS_MS).toEqual(CHOSUNG_HINT_STEPS_MS);
  });

  it("마지막 글자 힌트 뒤에도 3초 입력 여유가 남는다", () => {
    expect(QUESTION_MS - CHAR_HINT_STEPS_MS[CHAR_HINT_STEPS_MS.length - 1]).toBe(3_000);
  });

  it("초성 공개 수: 경계값마다 하나씩 늘어 4에서 멈춘다", () => {
    expect(revealedChosungCount(0)).toBe(0);
    expect(revealedChosungCount(4_999)).toBe(0);
    expect(revealedChosungCount(5_000)).toBe(1);
    expect(revealedChosungCount(7_499)).toBe(1);
    expect(revealedChosungCount(7_500)).toBe(2);
    expect(revealedChosungCount(9_999)).toBe(2);
    expect(revealedChosungCount(10_000)).toBe(3);
    expect(revealedChosungCount(12_499)).toBe(3);
    expect(revealedChosungCount(12_500)).toBe(4);
    expect(revealedChosungCount(21_000)).toBe(4);
    expect(revealedChosungCount(-100)).toBe(0);
    expect(revealedHintCount(7_500)).toBe(2);
  });

  it("글자 공개 수: 1~3글자, 4번째 글자는 절대 열지 않는다", () => {
    expect(revealedCharCount(14_999)).toBe(0);
    expect(revealedCharCount(15_000)).toBe(1);
    expect(revealedCharCount(16_499)).toBe(1);
    expect(revealedCharCount(16_500)).toBe(2);
    expect(revealedCharCount(17_999)).toBe(2);
    expect(revealedCharCount(18_000)).toBe(3);
    expect(revealedCharCount(21_000)).toBe(3);
    expect(revealedCharCount(999_999)).toBe(3);
  });

  it("hintSlotsDetailed: 숨김 → 초성 → 앞글자부터 전체 음절", () => {
    expect(hintSlotsDetailed("고진감래", 0)).toEqual([
      { char: "□", kind: "hidden" },
      { char: "□", kind: "hidden" },
      { char: "□", kind: "hidden" },
      { char: "□", kind: "hidden" },
    ]);
    expect(hintSlotsDetailed("고진감래", 7_500).map((s) => s.kind)).toEqual(["chosung", "chosung", "hidden", "hidden"]);
    expect(hintSlotsDetailed("고진감래", 16_500)).toEqual([
      { char: "고", kind: "char" },
      { char: "진", kind: "char" },
      { char: "ㄱ", kind: "chosung" },
      { char: "ㄹ", kind: "chosung" },
    ]);
    const end = hintSlotsDetailed("고진감래", QUESTION_MS);
    expect(end.map((s) => s.char)).toEqual(["고", "진", "감", "ㄹ"]);
    expect(end[3].kind).toBe("chosung");
    expect(hintSlotsDetailed("", 10_000)).toEqual([]);
  });

  it("hintSlots 는 글자 문자열만 돌려준다", () => {
    expect(hintSlots("고진감래", 0)).toEqual(["□", "□", "□", "□"]);
    expect(hintSlots("고진감래", 5_000)).toEqual(["ㄱ", "□", "□", "□"]);
    expect(hintSlots("고진감래", 12_500)).toEqual(["ㄱ", "ㅈ", "ㄱ", "ㄹ"]);
    expect(hintSlots("고진감래", 15_000)).toEqual(["고", "ㅈ", "ㄱ", "ㄹ"]);
    expect(hintSlots("고진감래", 18_000)).toEqual(["고", "진", "감", "ㄹ"]);
  });
});

describe("3/2/1 점수", () => {
  it("5초 전 3점, 15초 전 2점, 그 뒤 1점", () => {
    expect(scoreForAnswer(0)).toBe(3);
    expect(scoreForAnswer(4_999)).toBe(3);
    expect(scoreForAnswer(5_000)).toBe(2);
    expect(scoreForAnswer(14_999)).toBe(2);
    expect(scoreForAnswer(15_000)).toBe(1);
    expect(scoreForAnswer(20_999)).toBe(1);
  });

  it("hintTier 는 점수·문구·종류를 함께 준다", () => {
    expect(hintTier(0)).toEqual({ score: 3, label: "노힌트 +3점", kind: "none" });
    expect(hintTier(5_000)).toEqual({ score: 2, label: "초성 힌트 +2점", kind: "chosung" });
    expect(hintTier(14_999).score).toBe(2);
    expect(hintTier(15_000)).toEqual({ score: 1, label: "글자 힌트 +1점", kind: "char" });
  });
});
