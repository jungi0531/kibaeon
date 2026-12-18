import { describe, expect, it } from "vitest";
import { isHangulSyllable } from "@/lib/hangul";
import { TUBE_WORDS, isTubeWord } from "./words";

describe("튜브 대전 단어", () => {
  it("190~220개", () => {
    expect(TUBE_WORDS.length).toBeGreaterThanOrEqual(190);
    expect(TUBE_WORDS.length).toBeLessThanOrEqual(220);
  });

  it("모두 2~3글자", () => {
    for (const word of TUBE_WORDS) {
      const length = Array.from(word).length;
      expect(length, word).toBeGreaterThanOrEqual(2);
      expect(length, word).toBeLessThanOrEqual(3);
    }
  });

  it("완성형 한글만(공백·자모·영문·숫자 없음)", () => {
    for (const word of TUBE_WORDS) expect(Array.from(word).every(isHangulSyllable), word).toBe(true);
  });

  it("중복 없음", () => {
    expect(new Set(TUBE_WORDS).size).toBe(TUBE_WORDS.length);
  });

  it("어떤 단어도 다른 단어의 앞부분이 아니다(정확히 일치하면 바로 제출되므로)", () => {
    for (const a of TUBE_WORDS) {
      for (const b of TUBE_WORDS) if (a !== b) expect(b.startsWith(a), `${a} → ${b}`).toBe(false);
    }
  });

  it("isTubeWord: 목록에 있는 단어만", () => {
    expect(isTubeWord(TUBE_WORDS[0])).toBe(true);
    expect(isTubeWord("없는말말")).toBe(false);
    expect(isTubeWord(3)).toBe(false);
    expect(isTubeWord("")).toBe(false);
  });
});
