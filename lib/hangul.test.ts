import { describe, expect, it } from "vitest";
import {
  charToJamo,
  commonPrefixLength,
  countJamo,
  isCompatJamo,
  isHangulSyllable,
  toJamo,
  typingSpeed,
} from "./hangul";

describe("자모 분해", () => {
  it("받침 없는 음절은 초성+중성, 받침 있으면 +종성", () => {
    expect(toJamo("가")).toEqual(["ㄱ", "ㅏ"]);
    expect(toJamo("한")).toEqual(["ㅎ", "ㅏ", "ㄴ"]);
    expect(toJamo("힣")).toEqual(["ㅎ", "ㅣ", "ㅎ"]);
  });

  it("여러 글자는 순서대로 이어 붙인다", () => {
    expect(toJamo("한글")).toEqual(["ㅎ", "ㅏ", "ㄴ", "ㄱ", "ㅡ", "ㄹ"]);
  });

  it("겹모음은 두벌식 키 순서대로 2개로 나눈다", () => {
    expect(toJamo("과")).toEqual(["ㄱ", "ㅗ", "ㅏ"]);
    expect(toJamo("왜")).toEqual(["ㅇ", "ㅗ", "ㅐ"]);
    expect(toJamo("의")).toEqual(["ㅇ", "ㅡ", "ㅣ"]);
    expect(toJamo("뭐")).toEqual(["ㅁ", "ㅜ", "ㅓ"]);
  });

  it("겹받침은 2개로 나눈다", () => {
    expect(toJamo("닭")).toEqual(["ㄷ", "ㅏ", "ㄹ", "ㄱ"]);
    expect(toJamo("없")).toEqual(["ㅇ", "ㅓ", "ㅂ", "ㅅ"]);
    expect(toJamo("앉")).toEqual(["ㅇ", "ㅏ", "ㄴ", "ㅈ"]);
  });

  it("쌍자음(된소리)은 Shift+1키라서 1개", () => {
    expect(toJamo("까")).toEqual(["ㄲ", "ㅏ"]);
    expect(toJamo("있")).toEqual(["ㅇ", "ㅣ", "ㅆ"]);
    expect(toJamo("쪽")).toEqual(["ㅉ", "ㅗ", "ㄱ"]);
  });

  it("조합 중 단독 자모도 분해한다(겹자모 포함)", () => {
    expect(charToJamo("ㅎ")).toEqual(["ㅎ"]);
    expect(charToJamo("ㅘ")).toEqual(["ㅗ", "ㅏ"]);
    expect(charToJamo("ㄳ")).toEqual(["ㄱ", "ㅅ"]);
  });

  it("영어·숫자·공백·문장부호는 1개씩 그대로", () => {
    expect(toJamo("A b")).toEqual(["A", " ", "b"]);
    expect(toJamo("12.!?")).toEqual(["1", "2", ".", "!", "?"]);
    expect(toJamo("한 번!")).toEqual(["ㅎ", "ㅏ", "ㄴ", " ", "ㅂ", "ㅓ", "ㄴ", "!"]);
  });

  it("빈 문자열", () => {
    expect(toJamo("")).toEqual([]);
    expect(countJamo("")).toBe(0);
  });

  it("문자 종류 판별", () => {
    expect(isHangulSyllable("가")).toBe(true);
    expect(isHangulSyllable("ㄱ")).toBe(false);
    expect(isCompatJamo("ㄱ")).toBe(true);
    expect(isCompatJamo("ㅣ")).toBe(true);
    expect(isCompatJamo("a")).toBe(false);
  });
});

describe("타 수 세기", () => {
  it("음절별 타 수", () => {
    expect(countJamo("가")).toBe(2);
    expect(countJamo("각")).toBe(3);
    expect(countJamo("과")).toBe(3);
    expect(countJamo("곽")).toBe(4);
    expect(countJamo("닭")).toBe(4);
    expect(countJamo("뷁")).toBe(5); // ㅂ ㅜ ㅔ ㄹ ㄱ
    expect(countJamo("까")).toBe(2);
  });

  it("문장 단위", () => {
    expect(countJamo("키배온")).toBe(2 + 2 + 3);
    expect(countJamo("a 1.")).toBe(4);
  });
});

describe("typingSpeed (타/분)", () => {
  it("1분에 300타", () => {
    expect(typingSpeed(300, 60_000)).toBe(300);
  });

  it("30초에 100타 → 200타/분, 반올림", () => {
    expect(typingSpeed(100, 30_000)).toBe(200);
    expect(typingSpeed(10, 7_000)).toBe(86);
  });

  it("0초·음수 시간은 0 (0으로 나누지 않음)", () => {
    expect(typingSpeed(10, 0)).toBe(0);
    expect(typingSpeed(10, -5)).toBe(0);
    expect(typingSpeed(0, 1000)).toBe(0);
  });
});

describe("commonPrefixLength", () => {
  it("공통 접두부 길이", () => {
    expect(commonPrefixLength([1, 2, 3], [1, 2, 4])).toBe(2);
    expect(commonPrefixLength([], [1])).toBe(0);
    expect(commonPrefixLength([1, 2], [1, 2])).toBe(2);
  });
});

describe("보강: 경계값", () => {
  it("완성형 범위 양 끝(가, 힣)과 바로 바깥", () => {
    expect(isHangulSyllable("가")).toBe(true);
    expect(isHangulSyllable("힣")).toBe(true);
    expect(isHangulSyllable(String.fromCharCode(0xac00 - 1))).toBe(false);
    expect(isHangulSyllable(String.fromCharCode(0xd7a3 + 1))).toBe(false);
  });

  it("호환 자모 범위 양 끝(ㄱ, ㅣ)과 바로 바깥", () => {
    expect(isCompatJamo(String.fromCharCode(0x3131))).toBe(true);
    expect(isCompatJamo(String.fromCharCode(0x3163))).toBe(true);
    expect(isCompatJamo(String.fromCharCode(0x3130))).toBe(false);
    expect(isCompatJamo(String.fromCharCode(0x3164))).toBe(false);
  });

  it("서로게이트 쌍 문자(이모지)는 1타, 쪼개지 않는다", () => {
    expect(toJamo("가😀")).toEqual(["ㄱ", "ㅏ", "😀"]);
    expect(countJamo("😀")).toBe(1);
  });

  it("빈 문자열에 대한 판별은 false", () => {
    expect(isHangulSyllable("")).toBe(false);
    expect(isCompatJamo("")).toBe(false);
  });
});
