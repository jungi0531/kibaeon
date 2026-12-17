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

describe("보강: 방 코드", () => {
  it("난수 함수에 (6, 32)를 요청하고, 인덱스를 그대로 문자로 바꾼다", () => {
    const calls: [number, number][] = [];
    const code = generateRoomCode((count, max) => {
      calls.push([count, max]);
      return [0, 1, 2, 29, 30, 31];
    });
    expect(calls).toEqual([[6, 32]]);
    expect(code).toBe("ABC789");
  });

  it("32개 문자가 모두 나올 수 있다", () => {
    const all = Array.from({ length: 32 }, (_, i) => generateRoomCode((n) => Array(n).fill(i))[0]).join("");
    expect(all).toBe(ROOM_CODE_ALPHABET);
  });

  it("무작위 생성 결과는 알파벳 안의 문자만", () => {
    for (let i = 0; i < 200; i++) {
      for (const c of generateRoomCode()) expect(ROOM_CODE_ALPHABET).toContain(c);
    }
  });

  it("검증 엣지: 7자, 빈 문자열, 한글, 공백 포함, 헷갈리는 문자 하나만", () => {
    expect(isValidRoomCode("ABC2345")).toBe(false);
    expect(isValidRoomCode("")).toBe(false);
    expect(isValidRoomCode("가나다라마바")).toBe(false);
    expect(isValidRoomCode("ABC 23")).toBe(false);
    expect(isValidRoomCode("ABCDE0")).toBe(false);
    expect(isValidRoomCode("ABCDEO")).toBe(false);
    expect(isValidRoomCode("ABCDE1")).toBe(false);
    expect(isValidRoomCode("ABCDEI")).toBe(false);
  });

  it("정리: 중간 공백·여러 하이픈, 정리 후 검증", () => {
    expect(normalizeRoomCode("k7p 2qx")).toBe("K7P2QX");
    expect(normalizeRoomCode("K7P--2QX")).toBe("K7P2QX");
    expect(isValidRoomCode(normalizeRoomCode(" k7p-2qx\n"))).toBe(true);
  });
});
