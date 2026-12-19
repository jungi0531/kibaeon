import { describe, expect, it } from "vitest";
import { isHangulSyllable } from "@/lib/hangul";
import {
  ALL_BATTERY_WORDS,
  BATTERY_WORDS,
  BATTERY_WORD_PACKS,
  getBatteryWordPool,
  isBatteryWord,
  normalizeBatteryWordPacks,
  parseWordPacksParam,
  serializeWordPacksParam,
  toggleBatteryWordPack,
} from "./words";

describe("배터리 쟁탈전 단어 모음", () => {
  it("2종(일상·사자성어)이 정의돼 있다", () => {
    expect(BATTERY_WORD_PACKS.map((p) => p.id)).toEqual(["daily", "idiom"]);
    expect(BATTERY_WORD_PACKS.map((p) => p.label)).toEqual(["일상", "사자성어"]);
    expect(BATTERY_WORDS.length).toBe(210);
    expect(BATTERY_WORD_PACKS[1].words.length).toBeGreaterThanOrEqual(250);
    expect(BATTERY_WORD_PACKS[1].words.length).toBeLessThanOrEqual(345);
  });

  it("일상은 2~3글자, 사자성어는 4글자", () => {
    for (const pack of BATTERY_WORD_PACKS) {
      for (const word of pack.words) {
        const length = Array.from(word).length;
        if (pack.id === "daily") {
          expect(length, word).toBeGreaterThanOrEqual(2);
          expect(length, word).toBeLessThanOrEqual(3);
        } else {
          expect(length, word).toBe(4);
        }
      }
    }
  });

  it("2개 팩 전체가 완성형 한글만(공백·자모·영문·숫자 없음)", () => {
    for (const word of ALL_BATTERY_WORDS) expect(Array.from(word).every(isHangulSyllable), word).toBe(true);
  });

  it("2개 팩 합집합에 중복 없음", () => {
    expect(new Set(ALL_BATTERY_WORDS).size).toBe(ALL_BATTERY_WORDS.length);
  });

  it("2개 팩 합집합에서 어떤 단어도 다른 단어의 앞부분이 아니다(복수 선택해도 정확 일치 제출 안전)", () => {
    for (const a of ALL_BATTERY_WORDS) {
      for (const b of ALL_BATTERY_WORDS) if (a !== b) expect(b.startsWith(a), `${a} → ${b}`).toBe(false);
    }
  });

  it("getBatteryWordPool: 선택한 팩 합집합, 빈 배열이면 daily 폴백", () => {
    expect(getBatteryWordPool([])).toEqual(BATTERY_WORDS);
    expect(getBatteryWordPool(["idiom"]).length).toBe(BATTERY_WORD_PACKS[1].words.length);
    expect(getBatteryWordPool(["idiom", "daily"]).length).toBe(BATTERY_WORDS.length + BATTERY_WORD_PACKS[1].words.length);
  });

  it("toggleBatteryWordPack: 복수 선택 가능, 마지막 1개는 해제되지 않는다", () => {
    expect(toggleBatteryWordPack(["daily"], "daily")).toEqual(["daily"]);
    expect(toggleBatteryWordPack(["daily"], "idiom")).toEqual(["daily", "idiom"]);
    expect(toggleBatteryWordPack(["daily", "idiom"], "daily")).toEqual(["idiom"]);
    expect(toggleBatteryWordPack(["idiom"], "idiom")).toEqual(["idiom"]);
  });

  it("normalizeBatteryWordPacks / URL 파라미터 직렬화·파싱", () => {
    expect(normalizeBatteryWordPacks(["idiom", "daily", "idiom"])).toEqual(["daily", "idiom"]);
    expect(normalizeBatteryWordPacks(["cs", "economy"])).toEqual(["daily"]);
    expect(normalizeBatteryWordPacks(["cs", "idiom", "economy"])).toEqual(["idiom"]);
    expect(normalizeBatteryWordPacks(["unknown"])).toEqual(["daily"]);
    expect(serializeWordPacksParam(["daily"])).toBeNull();
    expect(serializeWordPacksParam(["idiom", "daily"])).toBe("daily,idiom");
    expect(parseWordPacksParam("idiom,cs")).toEqual(["idiom"]);
    expect(parseWordPacksParam("cs,economy")).toEqual(["daily"]);
    expect(parseWordPacksParam(["idiom", "economy"])).toEqual(["idiom"]);
    expect(parseWordPacksParam(null)).toEqual(["daily"]);
  });

  it("isBatteryWord: 2개 팩 전체 합집합에 대해 true", () => {
    for (const pack of BATTERY_WORD_PACKS) {
      expect(isBatteryWord(pack.words[0]), pack.id).toBe(true);
    }
    expect(isBatteryWord("없는말말")).toBe(false);
    expect(isBatteryWord(3)).toBe(false);
    expect(isBatteryWord("")).toBe(false);
  });
});
