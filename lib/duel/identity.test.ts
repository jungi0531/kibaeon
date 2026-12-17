import { describe, expect, it } from "vitest";
import { createPlayerId, effectiveGuest, isValidNickname, normalizeNickname, parseGuest, withNickname } from "./identity";

describe("닉네임", () => {
  it("공백 정리, 최대 12자", () => {
    expect(normalizeNickname("  타자   왕  ")).toBe("타자 왕");
    expect(normalizeNickname("가나다라마바사아자차카타파하")).toBe("가나다라마바사아자차카타");
    expect(normalizeNickname("   ")).toBe("");
  });

  it("유효성", () => {
    expect(isValidNickname("키배온")).toBe(true);
    expect(isValidNickname("")).toBe(false);
    expect(isValidNickname(" 앞공백")).toBe(false);
  });
});

describe("게스트 신원", () => {
  it("저장값 파싱", () => {
    expect(parseGuest(JSON.stringify({ playerId: "12345678-aaaa", nickname: "가나" }))).toEqual({ playerId: "12345678-aaaa", nickname: "가나" });
    expect(parseGuest(null)).toBeNull();
    expect(parseGuest("{bad")).toBeNull();
    expect(parseGuest(JSON.stringify({ playerId: "x", nickname: "가나" }))).toBeNull();
    expect(parseGuest(JSON.stringify({ playerId: "12345678-aaaa", nickname: "  " }))).toBeNull();
  });

  it("닉네임을 바꿔도 playerId 는 유지", () => {
    const first = withNickname(null, " 처음 ", () => "id-00000001");
    expect(first).toEqual({ playerId: "id-00000001", nickname: "처음" });
    expect(withNickname(first, "바꿈", () => "id-new")).toEqual({ playerId: "id-00000001", nickname: "바꿈" });
  });

  it("uuid 형식", () => {
    expect(createPlayerId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});

describe("effectiveGuest (로그인하면 프로필 닉네임)", () => {
  it("로그인 안 했으면 게스트 그대로", () => {
    const guest = { playerId: "id-00000001", nickname: "게스트" };
    expect(effectiveGuest(guest, null)).toBe(guest);
    expect(effectiveGuest(null, null)).toBeNull();
  });

  it("로그인했으면 playerId 는 유지하고 닉네임만 프로필 것으로", () => {
    expect(effectiveGuest({ playerId: "id-00000001", nickname: "게스트" }, { nickname: "프로필" })).toEqual({
      playerId: "id-00000001",
      nickname: "프로필",
    });
  });

  it("게스트 신원이 아직 없으면 null (먼저 playerId 를 만들어야 함)", () => {
    expect(effectiveGuest(null, { nickname: "프로필" })).toBeNull();
  });
});
