import { describe, expect, it } from "vitest";
import { FOCUSABLE_SELECTOR, nextFocusIndex } from "./focus-trap";

describe("nextFocusIndex (Tab/Shift+Tab 순환)", () => {
  it("Tab 은 다음으로, 마지막에서는 처음으로", () => {
    expect(nextFocusIndex(0, 3, false)).toBe(1);
    expect(nextFocusIndex(1, 3, false)).toBe(2);
    expect(nextFocusIndex(2, 3, false)).toBe(0);
  });
  it("Shift+Tab 은 이전으로, 처음에서는 마지막으로", () => {
    expect(nextFocusIndex(2, 3, true)).toBe(1);
    expect(nextFocusIndex(0, 3, true)).toBe(2);
  });
  it("포커스가 목록 밖(-1)이면 Tab 은 처음, Shift+Tab 은 마지막", () => {
    expect(nextFocusIndex(-1, 3, false)).toBe(0);
    expect(nextFocusIndex(-1, 3, true)).toBe(2);
  });
  it("하나뿐이면 그 자리", () => {
    expect(nextFocusIndex(0, 1, false)).toBe(0);
    expect(nextFocusIndex(0, 1, true)).toBe(0);
  });
  it("비어 있거나 숫자가 이상하면 -1", () => {
    expect(nextFocusIndex(0, 0, false)).toBe(-1);
    expect(nextFocusIndex(0, -2, true)).toBe(-1);
    expect(nextFocusIndex(0, Number.NaN, false)).toBe(-1);
  });
  it("범위를 넘은 현재 값은 목록 밖으로 본다", () => {
    expect(nextFocusIndex(7, 3, false)).toBe(0);
    expect(nextFocusIndex(Number.NaN, 3, true)).toBe(2);
  });
});

describe("FOCUSABLE_SELECTOR", () => {
  it("링크·버튼·입력을 고르고 비활성·tabindex=-1 은 뺀다", () => {
    expect(FOCUSABLE_SELECTOR).toContain("a[href]");
    expect(FOCUSABLE_SELECTOR).toContain("button:not([disabled])");
    expect(FOCUSABLE_SELECTOR).toContain("input:not([disabled])");
    expect(FOCUSABLE_SELECTOR).toContain('[tabindex]:not([tabindex="-1"])');
  });
  it("모든 선택자가 tabindex=-1 을 뺀다(라디오 그룹의 고르지 않은 칸은 Tab 순환에서 빠진다)", () => {
    for (const part of FOCUSABLE_SELECTOR.split(", ")) {
      expect(part, part).toContain(':not([tabindex="-1"])');
    }
  });
});
