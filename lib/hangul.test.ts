import { describe, expect, it } from "vitest";
import { accuracy, compareJamo, countJamo, toJamo, typingSpeed } from "./hangul";

describe("toJamo / countJamo", () => {
  it("받침 없는 음절은 2타, 받침 있으면 3타", () => {
    expect(toJamo("가")).toEqual(["ㄱ", "ㅏ"]);
    expect(toJamo("한")).toEqual(["ㅎ", "ㅏ", "ㄴ"]);
  });

  it("겹모음·겹받침은 두벌식 키 입력대로 2타로 센다", () => {
    expect(toJamo("과")).toEqual(["ㄱ", "ㅗ", "ㅏ"]);
    expect(toJamo("닭")).toEqual(["ㄷ", "ㅏ", "ㄹ", "ㄱ"]);
  });

  it("된소리는 1타", () => {
    expect(countJamo("까")).toBe(2);
  });

  it("한글 외 문자·공백은 1타, 조합 중 단독 자모도 처리", () => {
    expect(countJamo("a 1.")).toBe(4);
    expect(toJamo("ㅎ")).toEqual(["ㅎ"]);
    expect(countJamo("키배온")).toBe(2 + 2 + 3);
  });
});

describe("typingSpeed", () => {
  it("타/분 계산", () => {
    expect(typingSpeed(300, 60000)).toBe(300);
    expect(typingSpeed(100, 30000)).toBe(200);
    expect(typingSpeed(10, 0)).toBe(0);
  });
});

describe("compareJamo / accuracy", () => {
  it("조합 중인 글자(ㅎ→하→한)도 자모 단위로 진행도가 오른다", () => {
    expect(compareJamo("한글", "ㅎ").correctJamo).toBe(1);
    expect(compareJamo("한글", "하").correctJamo).toBe(2);
    expect(compareJamo("한글", "한").correctJamo).toBe(3);
  });

  it("오타는 correct 에서 빠지고 progress 는 0~1", () => {
    const r = compareJamo("가나", "가너");
    expect(r).toMatchObject({ targetJamo: 4, typedJamo: 4, correctJamo: 3, progress: 1 });
    expect(accuracy(r.correctJamo, r.typedJamo)).toBe(75);
    expect(accuracy(0, 0)).toBe(100);
  });
});
