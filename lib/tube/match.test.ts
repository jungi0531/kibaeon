import { describe, expect, it } from "vitest";
import { enterSubmits, exactTarget, matchWord, submitTarget } from "./match";

describe("입력 ↔ 카드 단어 일치(로컬 하이라이트)", () => {
  it("빈 입력은 아무것도 일치하지 않는다", () => {
    expect(matchWord("", "사과")).toBeNull();
    expect(matchWord("   ", "사과")).toBeNull();
  });

  it("확정된 앞부분이 같으면 그 글자 수만큼", () => {
    expect(matchWord("사", "사과")).toEqual({ chars: 1, partial: false, complete: false });
    expect(matchWord("사과", "사과")).toEqual({ chars: 2, partial: false, complete: true });
  });

  it("조합 중 글자는 자모 단위로 부분 일치(ㅅ → 사과, 삭 → 사과의 '사' + 부분)", () => {
    expect(matchWord("ㅅ", "사과")).toEqual({ chars: 0, partial: true, complete: false });
    expect(matchWord("사ㄱ", "사과")).toEqual({ chars: 1, partial: true, complete: false });
    // 두벌식에서 '삭' 은 다음 글자 '과' 의 초성 ㄱ 이 앞 글자 받침으로 잠시 붙은 상태
    expect(matchWord("삭", "사과")).toEqual({ chars: 1, partial: true, complete: false });
    expect(matchWord("사고", "사과")).toEqual({ chars: 1, partial: true, complete: false });
  });

  it("겹모음·받침이 있는 단어도 자모 순서대로", () => {
    expect(matchWord("가", "가방")).toEqual({ chars: 1, partial: false, complete: false });
    expect(matchWord("가바", "가방")).toEqual({ chars: 1, partial: true, complete: false });
    expect(matchWord("코", "코끼리")).toEqual({ chars: 1, partial: false, complete: false });
  });

  it("어긋나면 null", () => {
    expect(matchWord("사기", "사과")).toBeNull();
    expect(matchWord("ㅂ", "사과")).toBeNull();
    expect(matchWord("사과즙", "사과")).toBeNull();
  });

  it("앞뒤 공백은 무시", () => {
    expect(matchWord(" 사과 ", "사과")).toEqual({ chars: 2, partial: false, complete: true });
  });

  it("exactTarget: 보이는 단어 중 정확히 같은 것", () => {
    expect(exactTarget("사과", ["포도", "사과"])).toBe("사과");
    expect(exactTarget(" 사과", ["포도", "사과"])).toBe("사과");
    expect(exactTarget("사", ["포도", "사과"])).toBeNull();
    expect(exactTarget("", ["포도"])).toBeNull();
  });
});

describe("제출 판정(submitTarget)", () => {
  it("조합 중에는 정확히 같아도 절대 제출하지 않는다", () => {
    expect(submitTarget("사과", true, ["사과"])).toBeNull();
  });
  it("조합이 끝났고 보이는 단어와 정확히 같을 때만", () => {
    expect(submitTarget("사과", false, ["사과", "포도"])).toBe("사과");
    expect(submitTarget("사", false, ["사과"])).toBeNull();
    expect(submitTarget("수박", false, ["사과"])).toBeNull();
  });
});

describe("Enter 제출 여부(enterSubmits)", () => {
  const base = { key: "Enter", nativeComposing: false, keyCode: 13, composing: false };

  it("조합이 끝난 상태의 Enter 만 제출", () => {
    expect(enterSubmits(base)).toBe(true);
  });

  it("Enter 가 아니면 제출하지 않는다", () => {
    expect(enterSubmits({ ...base, key: " " })).toBe(false);
  });

  it("조합 중(isComposing·keyCode 229·composition 이벤트로 기억한 상태)이면 무시", () => {
    expect(enterSubmits({ ...base, nativeComposing: true })).toBe(false);
    expect(enterSubmits({ ...base, keyCode: 229 })).toBe(false);
    expect(enterSubmits({ ...base, composing: true })).toBe(false);
  });
});
