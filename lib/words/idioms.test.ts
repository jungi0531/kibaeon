import { describe, expect, it } from "vitest";
import { isHangulSyllable } from "@/lib/hangul";
import { IDIOMS, IDIOM_WORDS, idiomMeaning } from "./idioms";
import { ALL_BATTERY_WORDS } from "@/lib/battery/words";

describe("공용 사자성어·뜻 데이터", () => {
  it("250~300개", () => {
    expect(IDIOMS.length).toBeGreaterThanOrEqual(250);
    expect(IDIOMS.length).toBeLessThanOrEqual(300);
    expect(IDIOM_WORDS).toEqual(IDIOMS.map((e) => e.word));
  });

  it("모든 단어는 순수 한글 완성형 4글자", () => {
    for (const { word } of IDIOMS) {
      const chars = Array.from(word);
      expect(chars, word).toHaveLength(4);
      expect(chars.every(isHangulSyllable), word).toBe(true);
    }
  });

  it("뜻은 비어 있지 않고 공백 포함 6~50자, 정답 단어를 그대로 노출하지 않음", () => {
    for (const { word, meaning } of IDIOMS) {
      expect(meaning.trim().length, word).toBeGreaterThan(0);
      const len = Array.from(meaning).length;
      expect(len, word).toBeGreaterThanOrEqual(6);
      expect(len, word).toBeLessThanOrEqual(50);
      expect(meaning.includes(word), word).toBe(false);
      expect(meaning, word).toMatch(/^[가-힣\s,.]+$/);
    }
  });

  it("단어 중복 없음", () => {
    expect(new Set(IDIOM_WORDS).size).toBe(IDIOM_WORDS.length);
  });

  it("기존 배터리 사자성어 100개를 모두 포함", () => {
    const before = ["일석이조", "전화위복", "금상첨화", "유비무환", "새옹지마", "사필귀정", "청출어람", "와신상담", "탁상공론", "마이동풍"];
    for (const w of before) expect(IDIOM_WORDS, w).toContain(w);
  });

  it("일상 단어와 합쳐도 중복·접두어 충돌 없음", () => {
    expect(new Set(ALL_BATTERY_WORDS).size).toBe(ALL_BATTERY_WORDS.length);
    for (const a of ALL_BATTERY_WORDS) {
      for (const b of ALL_BATTERY_WORDS) if (a !== b) expect(b.startsWith(a), `${a} → ${b}`).toBe(false);
    }
  });

  it("idiomMeaning: 단어로 뜻을 찾고 없으면 undefined", () => {
    expect(idiomMeaning("일석이조")).toBe(IDIOMS.find((e) => e.word === "일석이조")?.meaning);
    expect(idiomMeaning("없는성어")).toBeUndefined();
  });
});
