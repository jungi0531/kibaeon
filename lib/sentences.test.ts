import { describe, expect, it } from "vitest";
import { SENTENCES, getSentence, randomSentence } from "./sentences";

describe("문장 목록", () => {
  it("40개 이상", () => {
    expect(SENTENCES.length).toBeGreaterThanOrEqual(40);
  });

  it("각 문장은 15~40자", () => {
    for (const { text } of SENTENCES) {
      const length = Array.from(text).length;
      expect(length, text).toBeGreaterThanOrEqual(15);
      expect(length, text).toBeLessThanOrEqual(40);
    }
  });

  it("완성형 한글·공백·기본 문장부호만, 앞뒤·연속 공백 없음, 문장부호 소량", () => {
    for (const { text } of SENTENCES) {
      expect(text, text).toMatch(/^[가-힣 .,!?]+$/);
      expect(text, text).toBe(text.trim());
      expect(text, text).not.toMatch(/ {2}/);
      expect(text.replace(/[^.,!?]/g, "").length, text).toBeLessThanOrEqual(2);
    }
  });

  it("중복 없음, id 는 1부터 연속", () => {
    expect(new Set(SENTENCES.map((s) => s.text)).size).toBe(SENTENCES.length);
    SENTENCES.forEach((s, i) => expect(s.id).toBe(i + 1));
  });
});

describe("getSentence", () => {
  it("id 로 조회", () => {
    expect(getSentence(1)).toBe(SENTENCES[0]);
    expect(getSentence(SENTENCES.length)?.id).toBe(SENTENCES.length);
  });

  it("없는 id·정수 아님은 undefined", () => {
    expect(getSentence(0)).toBeUndefined();
    expect(getSentence(SENTENCES.length + 1)).toBeUndefined();
    expect(getSentence(1.5)).toBeUndefined();
    expect(getSentence(Number.NaN)).toBeUndefined();
  });
});

describe("randomSentence", () => {
  it("rng 경계값에서도 목록 안의 문장", () => {
    expect(randomSentence(undefined, () => 0)).toBe(SENTENCES[0]);
    expect(randomSentence(undefined, () => 0.999999)).toBe(SENTENCES[SENTENCES.length - 1]);
    expect(randomSentence(undefined, () => 1)).toBe(SENTENCES[SENTENCES.length - 1]);
  });

  it("excludeId 는 고르지 않는다", () => {
    for (let i = 0; i < 50; i++) {
      expect(randomSentence(1, () => 0).id).not.toBe(1);
      expect(randomSentence(3, () => i / 50).id).not.toBe(3);
    }
  });
});

describe("보강: 문장", () => {
  it("모든 문장은 문장부호로 끝난다(마지막 한글이 조합 중으로 남지 않도록)", () => {
    for (const { text } of SENTENCES) expect(text, text).toMatch(/[.!?]$/);
  });

  it("문장이 하나뿐인 목록이 아니므로 excludeId 를 줘도 항상 다른 문장을 찾는다", () => {
    for (const s of SENTENCES) expect(randomSentence(s.id, () => 0.5).id).not.toBe(s.id);
  });
});
