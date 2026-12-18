import { describe, expect, it } from "vitest";
import {
  HINT_STEPS_MS,
  extractChosung,
  hintSlots,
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

describe("초성 힌트 공개 단계 (5초·8초·11초·13초)", () => {
  it("시간 경과에 따라 0 → 1 → 2 → 3 → 4글자 순차 공개", () => {
    expect(HINT_STEPS_MS).toEqual([5_000, 8_000, 11_000, 13_000]);
    expect(revealedHintCount(0)).toBe(0);
    expect(revealedHintCount(4_999)).toBe(0);
    expect(revealedHintCount(5_000)).toBe(1);
    expect(revealedHintCount(7_999)).toBe(1);
    expect(revealedHintCount(8_000)).toBe(2);
    expect(revealedHintCount(10_999)).toBe(2);
    expect(revealedHintCount(11_000)).toBe(3);
    expect(revealedHintCount(12_999)).toBe(3);
    expect(revealedHintCount(13_000)).toBe(4);
    expect(revealedHintCount(15_000)).toBe(4);
  });

  it("hintSlots는 공개된 초성과 미공개 □를 반환한다", () => {
    expect(hintSlots("고진감래", 0)).toEqual(["□", "□", "□", "□"]);
    expect(hintSlots("고진감래", 5_000)).toEqual(["ㄱ", "□", "□", "□"]);
    expect(hintSlots("고진감래", 8_000)).toEqual(["ㄱ", "ㅈ", "□", "□"]);
    expect(hintSlots("고진감래", 11_000)).toEqual(["ㄱ", "ㅈ", "ㄱ", "□"]);
    expect(hintSlots("고진감래", 13_000)).toEqual(["ㄱ", "ㅈ", "ㄱ", "ㄹ"]);
  });

  it("힌트 공개 전(5초 미만)은 +2점, 힌트 공개 후(5초 이상)는 +1점", () => {
    expect(scoreForAnswer(0)).toBe(2);
    expect(scoreForAnswer(4_999)).toBe(2);
    expect(scoreForAnswer(5_000)).toBe(1);
    expect(scoreForAnswer(14_999)).toBe(1);
  });
});
