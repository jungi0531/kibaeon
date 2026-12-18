import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUIZ_COUNT,
  QUIZ_QUESTION_COUNTS,
  parseQuizCountParam,
  serializeQuizCountParam,
} from "./config";

describe("퀴즈 문제 수 설정", () => {
  it("프리셋은 10·20·30문제, 기본값은 10문제", () => {
    expect(QUIZ_QUESTION_COUNTS).toEqual([10, 20, 30]);
    expect(DEFAULT_QUIZ_COUNT).toBe(10);
  });

  it("URL count 파라미터를 안전하게 파싱하고 이상값은 10으로 폴백한다", () => {
    expect(parseQuizCountParam("10")).toBe(10);
    expect(parseQuizCountParam("20")).toBe(20);
    expect(parseQuizCountParam("30")).toBe(30);
    expect(parseQuizCountParam(["20", "30"])).toBe(20);
    expect(parseQuizCountParam("15")).toBe(10);
    expect(parseQuizCountParam("abc")).toBe(10);
    expect(parseQuizCountParam("")).toBe(10);
    expect(parseQuizCountParam(null)).toBe(10);
    expect(parseQuizCountParam(undefined)).toBe(10);
  });

  it("문제 수를 문자열로 직렬화한다", () => {
    expect(serializeQuizCountParam(10)).toBe("10");
    expect(serializeQuizCountParam(20)).toBe("20");
    expect(serializeQuizCountParam(30)).toBe("30");
  });
});
