import { describe, expect, it } from "vitest";
import {
  NO_NICKNAME_LABEL,
  canSaveRecords,
  displayNickname,
  initialAuthState,
  needsNicknameSetup,
  parseProfileRow,
  signedInProfile,
  type AuthState,
} from "./state";

const signedIn: AuthState = { status: "signedIn", userId: "u1", nickname: "가나", preview: false, profileKnown: true };
const noNickname: AuthState = { status: "signedIn", userId: "u1", nickname: null, preview: false, profileKnown: true };

describe("인증 상태 선택자", () => {
  it("초기 상태: 데모 모드면 disabled, 아니면 loading", () => {
    expect(initialAuthState(true)).toEqual({ status: "disabled" });
    expect(initialAuthState(false)).toEqual({ status: "loading" });
  });

  it("로그인 상태에는 이메일·실명이 없다(닉네임만)", () => {
    expect(Object.keys(signedIn).sort()).toEqual(["nickname", "preview", "profileKnown", "status", "userId"]);
  });

  it("로그인했고 닉네임을 정했을 때만 프로필", () => {
    expect(signedInProfile(signedIn)).toEqual({ nickname: "가나" });
    expect(signedInProfile(noNickname)).toBeNull();
    expect(signedInProfile({ status: "signedOut" })).toBeNull();
    expect(signedInProfile({ status: "loading" })).toBeNull();
    expect(signedInProfile({ status: "disabled" })).toBeNull();
  });

  it("닉네임 설정이 필요한 건 로그인했는데 닉네임이 없을 때뿐", () => {
    expect(needsNicknameSetup(noNickname)).toBe(true);
    expect(needsNicknameSetup({ ...noNickname, preview: true })).toBe(true);
    expect(needsNicknameSetup(signedIn)).toBe(false);
    expect(needsNicknameSetup({ status: "signedOut" })).toBe(false);
    expect(needsNicknameSetup({ status: "loading" })).toBe(false);
    expect(needsNicknameSetup({ status: "disabled" })).toBe(false);
  });

  it("프로필을 읽지 못했으면(네트워크 오류 등) 설정 화면으로 보내지 않는다 — 기존 닉네임을 덮어쓰지 않게", () => {
    expect(needsNicknameSetup({ ...noNickname, profileKnown: false })).toBe(false);
  });

  it("기록 저장은 실제 로그인 + 닉네임이 있을 때만(미리보기·게스트·데모·닉네임 없음은 저장하지 않음)", () => {
    expect(canSaveRecords(signedIn)).toBe(true);
    expect(canSaveRecords({ ...signedIn, preview: true })).toBe(false);
    expect(canSaveRecords(noNickname)).toBe(false);
    expect(canSaveRecords({ status: "signedOut" })).toBe(false);
    expect(canSaveRecords({ status: "disabled" })).toBe(false);
  });

  it("보여 줄 이름: 닉네임이 없으면 '닉네임 없음'", () => {
    expect(displayNickname("가나")).toBe("가나");
    expect(displayNickname(null)).toBe(NO_NICKNAME_LABEL);
    expect(NO_NICKNAME_LABEL).toBe("닉네임 없음");
  });
});

describe("parseProfileRow (profiles 행: unknown → 닉네임·캐릭터)", () => {
  it("규칙에 맞는 닉네임과 캐릭터", () => {
    expect(parseProfileRow({ nickname: "가나", character: "siot" })).toEqual({ nickname: "가나", character: "siot" });
  });

  it("행이 없으면 닉네임·캐릭터 모두 없음(자동으로 만들지 않는다)", () => {
    expect(parseProfileRow(null)).toEqual({ nickname: null, character: null });
    expect(parseProfileRow(undefined)).toEqual({ nickname: null, character: null });
    expect(parseProfileRow("가나")).toEqual({ nickname: null, character: null });
    expect(parseProfileRow([{ nickname: "가나" }])).toEqual({ nickname: null, character: null });
  });

  it("닉네임이 null 이거나 새 규칙을 어기면 '아직 안 정함'", () => {
    expect(parseProfileRow({ nickname: null }).nickname).toBeNull();
    expect(parseProfileRow({}).nickname).toBeNull();
    expect(parseProfileRow({ nickname: "" }).nickname).toBeNull();
    expect(parseProfileRow({ nickname: "가" }).nickname).toBeNull();
    expect(parseProfileRow({ nickname: " 앞공백" }).nickname).toBeNull();
    expect(parseProfileRow({ nickname: "Gil Dong" }).nickname).toBeNull();
    expect(parseProfileRow({ nickname: "가".repeat(13) }).nickname).toBeNull();
    expect(parseProfileRow({ nickname: 3 }).nickname).toBeNull();
  });

  it("모르는 캐릭터·문자열 아닌 캐릭터는 null", () => {
    expect(parseProfileRow({ nickname: "가나", character: "giyeok" }).character).toBeNull();
    expect(parseProfileRow({ nickname: "가나", character: 1 }).character).toBeNull();
    expect(parseProfileRow({ nickname: "가나", character: null }).character).toBeNull();
    expect(parseProfileRow({ nickname: null, character: "ieung" })).toEqual({ nickname: null, character: "ieung" });
  });
});
