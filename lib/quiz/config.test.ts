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

import {
  DEFAULT_QUIZ_PACK,
  QUESTION_MS,
  QUIZ_PACKS,
  QUIZ_PACK_META,
  REVEAL_MULTI_MS,
  REVEAL_SKIP_LOCK_MS,
  REVEAL_SOLO_SOLVED_MS,
  isQuizPack,
  parseQuizPackParam,
  serializeQuizPackParam,
} from "./config";

describe("사자성어 분류 팩", () => {
  it("팩은 전체·KBS 빈출·입문·기본, 기본값은 전체", () => {
    expect(QUIZ_PACKS).toEqual(["all", "kbs", "basic"]);
    expect(DEFAULT_QUIZ_PACK).toBe("all");
  });

  it("팩마다 이름·짧은 이름·설명이 있다", () => {
    expect(QUIZ_PACK_META.all).toEqual({ label: "전체", shortLabel: "전체", detail: "입문부터 시험 빈출까지 골고루" });
    expect(QUIZ_PACK_META.kbs).toEqual({ label: "KBS 빈출", shortLabel: "KBS 빈출", detail: "한국어능력시험 핵심 성어" });
    expect(QUIZ_PACK_META.basic).toEqual({ label: "입문·기본", shortLabel: "입문·기본", detail: "일상·교양 필수 성어" });
  });

  it("isQuizPack 은 세 값만 받는다", () => {
    expect(isQuizPack("all")).toBe(true);
    expect(isQuizPack("kbs")).toBe(true);
    expect(isQuizPack("basic")).toBe(true);
    expect(isQuizPack("KBS")).toBe(false);
    expect(isQuizPack(1)).toBe(false);
    expect(isQuizPack(undefined)).toBe(false);
  });

  it("URL pack 파라미터: 없거나 이상하면 전체(구버전 링크 호환)", () => {
    expect(parseQuizPackParam("kbs")).toBe("kbs");
    expect(parseQuizPackParam("basic")).toBe("basic");
    expect(parseQuizPackParam("all")).toBe("all");
    expect(parseQuizPackParam(["basic", "kbs"])).toBe("basic");
    expect(parseQuizPackParam("zzz")).toBe("all");
    expect(parseQuizPackParam("")).toBe("all");
    expect(parseQuizPackParam(null)).toBe("all");
    expect(parseQuizPackParam(undefined)).toBe("all");
  });

  it("팩을 그대로 직렬화하고 다시 파싱하면 같다", () => {
    for (const pack of QUIZ_PACKS) expect(parseQuizPackParam(serializeQuizPackParam(pack))).toBe(pack);
  });
});

describe("제한 시간·정답 공개 상수", () => {
  it("문제당 21초, 여럿 3초, 혼자 정답 4초, 스킵 잠금 0.5초", () => {
    expect(QUESTION_MS).toBe(21_000);
    expect(REVEAL_MULTI_MS).toBe(3_000);
    expect(REVEAL_SOLO_SOLVED_MS).toBe(4_000);
    expect(REVEAL_SKIP_LOCK_MS).toBe(500);
  });
});
