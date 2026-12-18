import { describe, expect, it } from "vitest";
import { CHARACTERS, CHARACTER_STORAGE_KEY, DEFAULT_CHARACTER, characterById, isCharacterId, parseCharacterId } from "./characters";

describe("키캡 캐릭터 목록", () => {
  it("세 캐릭터(ㅁ·ㅇ·ㅅ)가 public/characters 의 PNG 를 가리킨다", () => {
    expect(CHARACTERS.map((c) => c.id)).toEqual(["mieum", "ieung", "siot"]);
    expect(CHARACTERS.map((c) => c.src)).toEqual([
      "/characters/KEYCAP_01.png",
      "/characters/KEYCAP_02.png",
      "/characters/KEYCAP_03.png",
    ]);
    expect(CHARACTERS.map((c) => c.letter)).toEqual(["ㅁ", "ㅇ", "ㅅ"]);
    for (const c of CHARACTERS) expect(c.label.length).toBeGreaterThan(0);
  });

  it("기본 캐릭터는 목록의 첫 번째", () => {
    expect(DEFAULT_CHARACTER).toBe("mieum");
    expect(CHARACTER_STORAGE_KEY).toBe("kibaeon:character");
  });

  it("characterById 는 항상 캐릭터를 돌려준다", () => {
    expect(characterById("siot").letter).toBe("ㅅ");
  });
});

describe("parseCharacterId (저장소 값 검증)", () => {
  it("올바른 id 는 그대로", () => {
    expect(parseCharacterId("ieung")).toBe("ieung");
    expect(parseCharacterId("siot")).toBe("siot");
  });

  it("없거나 이상한 값은 기본값", () => {
    for (const v of [null, undefined, "", "KEYCAP_01", "Siot", " siot", 1, {}, ["siot"], "__proto__", "toString"]) {
      expect(parseCharacterId(v)).toBe(DEFAULT_CHARACTER);
    }
  });

  it("isCharacterId 는 타입 가드", () => {
    expect(isCharacterId("mieum")).toBe(true);
    expect(isCharacterId("constructor")).toBe(false);
    expect(isCharacterId(null)).toBe(false);
  });
});
