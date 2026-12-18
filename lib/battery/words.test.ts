import { describe, expect, it } from "vitest";
import { isHangulSyllable } from "@/lib/hangul";
import { BATTERY_WORDS, isBatteryWord } from "./words";

describe("배터리 쟁탈전 단어", () => {
  it("정확히 210개", () => {
    expect(BATTERY_WORDS.length).toBe(210);
  });

  it("모두 2~3글자", () => {
    for (const word of BATTERY_WORDS) {
      const length = Array.from(word).length;
      expect(length, word).toBeGreaterThanOrEqual(2);
      expect(length, word).toBeLessThanOrEqual(3);
    }
  });

  it("완성형 한글만(공백·자모·영문·숫자 없음)", () => {
    for (const word of BATTERY_WORDS) expect(Array.from(word).every(isHangulSyllable), word).toBe(true);
  });

  it("중복 없음", () => {
    expect(new Set(BATTERY_WORDS).size).toBe(BATTERY_WORDS.length);
  });

  it("어떤 단어도 다른 단어의 앞부분이 아니다(정확히 일치하면 바로 제출되므로)", () => {
    for (const a of BATTERY_WORDS) {
      for (const b of BATTERY_WORDS) if (a !== b) expect(b.startsWith(a), `${a} → ${b}`).toBe(false);
    }
  });

  it("isBatteryWord: 목록에 있는 단어만", () => {
    expect(isBatteryWord(BATTERY_WORDS[0])).toBe(true);
    expect(isBatteryWord("없는말말")).toBe(false);
    expect(isBatteryWord(3)).toBe(false);
    expect(isBatteryWord("")).toBe(false);
  });
});
