import { describe, expect, it } from "vitest";
import { enterSubmits, exactTarget, matchWord, submitTarget } from "./match";

describe("입력 ↔ 단어 일치(앞글자 하이라이트)", () => {
  it("확정된 앞부분이 같으면 그 글자 수", () => {
    expect(matchWord("사", "사과")).toEqual({ chars: 1, partial: false, complete: false });
    expect(matchWord("사과", "사과")).toEqual({ chars: 2, partial: false, complete: true });
  });
  it("조합 중인 마지막 글자는 자모로 비교(삭 → 사과 치는 중), 다음 글자는 partial", () => {
    expect(matchWord("삭", "사과")).toEqual({ chars: 1, partial: true, complete: false });
    expect(matchWord("ㅅ", "사과")).toEqual({ chars: 0, partial: true, complete: false });
  });
  it("다르거나 빈 입력이면 null", () => {
    expect(matchWord("포", "사과")).toBeNull();
    expect(matchWord("", "사과")).toBeNull();
    expect(matchWord("  ", "사과")).toBeNull();
  });
});

describe("제출 판정", () => {
  const words = ["사과", "포도"];
  it("보이는 단어와 정확히 같을 때만(앞뒤 공백 무시)", () => {
    expect(exactTarget(" 사과 ", words)).toBe("사과");
    expect(exactTarget("사", words)).toBeNull();
    expect(exactTarget("", words)).toBeNull();
  });
  it("조합 중이면 절대 제출하지 않는다", () => {
    expect(submitTarget("사과", true, words)).toBeNull();
    expect(submitTarget("사과", false, words)).toBe("사과");
  });
  it("Enter: isComposing·keyCode 229·composition 기억 중 하나라도 조합 중이면 제출 안 함", () => {
    const base = { key: "Enter", nativeComposing: false, keyCode: 13, composing: false };
    expect(enterSubmits(base)).toBe(true);
    expect(enterSubmits({ ...base, nativeComposing: true })).toBe(false);
    expect(enterSubmits({ ...base, keyCode: 229 })).toBe(false);
    expect(enterSubmits({ ...base, composing: true })).toBe(false);
    expect(enterSubmits({ ...base, key: " " })).toBe(false);
  });
});
