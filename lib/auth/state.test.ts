import { describe, expect, it } from "vitest";
import { canSaveRecords, initialAuthState, parseProfileNickname, signedInProfile, type AuthState } from "./state";

const signedIn: AuthState = { status: "signedIn", userId: "u1", email: "a@b.com", nickname: "가나", preview: false };

describe("인증 상태 선택자", () => {
  it("초기 상태: 데모 모드면 disabled, 아니면 loading", () => {
    expect(initialAuthState(true)).toEqual({ status: "disabled" });
    expect(initialAuthState(false)).toEqual({ status: "loading" });
  });

  it("로그인했을 때만 프로필", () => {
    expect(signedInProfile(signedIn)).toEqual({ nickname: "가나" });
    expect(signedInProfile({ status: "signedOut" })).toBeNull();
    expect(signedInProfile({ status: "loading" })).toBeNull();
    expect(signedInProfile({ status: "disabled" })).toBeNull();
  });

  it("기록 저장은 실제 로그인일 때만(미리보기·게스트·데모는 저장하지 않음)", () => {
    expect(canSaveRecords(signedIn)).toBe(true);
    expect(canSaveRecords({ ...signedIn, preview: true })).toBe(false);
    expect(canSaveRecords({ status: "signedOut" })).toBe(false);
    expect(canSaveRecords({ status: "disabled" })).toBe(false);
  });
});

describe("parseProfileNickname (profiles 행)", () => {
  it("규칙에 맞는 닉네임", () => {
    expect(parseProfileNickname({ nickname: "가나" })).toBe("가나");
  });

  it("행이 없거나 규칙을 어기면 null", () => {
    expect(parseProfileNickname(null)).toBeNull();
    expect(parseProfileNickname({})).toBeNull();
    expect(parseProfileNickname({ nickname: "" })).toBeNull();
    expect(parseProfileNickname({ nickname: " 앞공백" })).toBeNull();
    expect(parseProfileNickname({ nickname: "가".repeat(13) })).toBeNull();
    expect(parseProfileNickname({ nickname: 3 })).toBeNull();
  });
});
