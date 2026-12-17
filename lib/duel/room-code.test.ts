import { describe, expect, it } from "vitest";
import { ROOM_CODE_ALPHABET, generateRoomCode, isValidRoomCode, normalizeRoomCode } from "./room-code";

describe("방 코드", () => {
  it("헷갈리는 0·O·1·I 제외", () => {
    for (const c of "0O1I") expect(ROOM_CODE_ALPHABET).not.toContain(c);
    expect(ROOM_CODE_ALPHABET).toHaveLength(32);
  });

  it("6자리, 유효", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode();
      expect(code).toHaveLength(6);
      expect(isValidRoomCode(code)).toBe(true);
    }
  });

  it("주입한 난수로 결정적 생성", () => {
    expect(generateRoomCode((n) => Array(n).fill(0))).toBe("AAAAAA");
    expect(generateRoomCode((n) => Array(n).fill(31))).toBe("999999");
  });

  it("검증과 정리", () => {
    expect(isValidRoomCode("ABC234")).toBe(true);
    expect(isValidRoomCode("ABC23")).toBe(false);
    expect(isValidRoomCode("ABC0O1")).toBe(false);
    expect(isValidRoomCode("abc234")).toBe(false);
    expect(normalizeRoomCode(" abc-234 ")).toBe("ABC234");
  });
});
