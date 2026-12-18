import { describe, expect, it } from "vitest";
import { DAILY_QUOTES, ORIGINAL_AUTHOR } from "./quotes";

const sentenceCount = (text: string): number => (text.match(/\./g) ?? []).length;

describe("오늘의 필사 문장 모음", () => {
  it("40개 이상", () => {
    expect(DAILY_QUOTES.length).toBeGreaterThanOrEqual(40);
  });

  it("id 는 겹치지 않고 1~64자", () => {
    const ids = DAILY_QUOTES.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id.length).toBeGreaterThanOrEqual(1);
      expect(id.length).toBeLessThanOrEqual(64);
    }
  });

  it("문장은 겹치지 않는다", () => {
    const texts = DAILY_QUOTES.map((q) => q.text);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it.each(DAILY_QUOTES.map((q) => [q.id, q] as const))("%s: 한글·띄어쓰기·마침표·쉼표만", (_id, q) => {
    expect(q.text).toMatch(/^[가-힣 .,]+$/);
  });

  it.each(DAILY_QUOTES.map((q) => [q.id, q] as const))("%s: 55~130자, 2~3문장, 마침표로 끝난다", (_id, q) => {
    const length = Array.from(q.text).length;
    expect(length).toBeGreaterThanOrEqual(55);
    expect(length).toBeLessThanOrEqual(130);
    expect(sentenceCount(q.text)).toBeGreaterThanOrEqual(2);
    expect(sentenceCount(q.text)).toBeLessThanOrEqual(3);
    expect(q.text.endsWith(".")).toBe(true);
  });

  it.each(DAILY_QUOTES.map((q) => [q.id, q] as const))("%s: 앞뒤·겹친 공백이 없다", (_id, q) => {
    expect(q.text).toBe(q.text.trim());
    expect(q.text).not.toMatch(/\s{2,}/);
    expect(q.text).not.toMatch(/ [.,]/);
  });

  it("모두 지은이가 있다", () => {
    for (const q of DAILY_QUOTES) expect(q.author.trim().length).toBeGreaterThan(0);
  });

  it("고전과 키배온이 새로 쓴 문장이 고루 섞여 있다", () => {
    const original = DAILY_QUOTES.filter((q) => q.author === ORIGINAL_AUTHOR).length;
    expect(original).toBeGreaterThanOrEqual(8);
    expect(DAILY_QUOTES.length - original).toBeGreaterThanOrEqual(20);
  });

  it("금지 문구가 없다", () => {
    const all = DAILY_QUOTES.map((q) => `${q.text} ${q.author} ${q.source ?? ""}`).join("\n");
    expect(all).not.toMatch(/1\s*:\s*1|1대1|일대일|사수동/);
    expect(all).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
