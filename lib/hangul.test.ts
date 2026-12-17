import { describe, expect, it } from "vitest";
import {
  accuracy,
  charToJamo,
  commonPrefixLength,
  compareJamo,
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

describe("compareJamo / accuracy", () => {
  it("조합 중인 마지막 글자(ㅎ→하→한)는 오타가 아니다", () => {
    expect(compareJamo("한", "ㅎ")).toMatchObject({ typedJamo: 1, correctJamo: 1 });
    expect(compareJamo("한", "하")).toMatchObject({ typedJamo: 2, correctJamo: 2 });
    expect(compareJamo("한", "한")).toMatchObject({ typedJamo: 3, correctJamo: 3, progress: 1 });
  });

  it("오타는 correct 에서 빠진다", () => {
    const r = compareJamo("가나", "가너");
    expect(r).toMatchObject({ targetJamo: 4, typedJamo: 4, correctJamo: 3, progress: 1 });
    expect(accuracy(r.correctJamo, r.typedJamo)).toBe(75);
  });

  it("목표보다 긴 입력: progress 는 1로 고정, 넘친 자모는 정답이 아니다", () => {
    const r = compareJamo("가", "가나");
    expect(r).toMatchObject({ targetJamo: 2, typedJamo: 4, correctJamo: 2, progress: 1 });
  });

  it("빈 입력·빈 목표", () => {
    expect(compareJamo("가", "")).toMatchObject({ typedJamo: 0, correctJamo: 0, progress: 0 });
    expect(compareJamo("", "")).toMatchObject({ targetJamo: 0, progress: 0 });
    expect(accuracy(0, 0)).toBe(100);
  });
});

describe("commonPrefixLength", () => {
  it("공통 접두부 길이", () => {
    expect(commonPrefixLength([1, 2, 3], [1, 2, 4])).toBe(2);
    expect(commonPrefixLength([], [1])).toBe(0);
    expect(commonPrefixLength([1, 2], [1, 2])).toBe(2);
  });
});
