import { describe, expect, it } from "vitest";
import type { AuthState } from "./state";
import { WELCOME_PATH, nicknameSetupTarget, welcomeHref, welcomeReturnPath } from "./welcome";

const noNickname: AuthState = { status: "signedIn", userId: "u1", nickname: null, preview: false, profileKnown: true };
const withNickname: AuthState = { status: "signedIn", userId: "u1", nickname: "키캡123", preview: false, profileKnown: true };

describe("welcomeHref (닉네임 설정 화면 주소)", () => {
  it("돌아갈 곳이 로비면 next 없이", () => {
    expect(welcomeHref("/")).toBe(WELCOME_PATH);
    expect(WELCOME_PATH).toBe("/welcome");
  });

  it("돌아갈 경로를 인코딩해 붙인다", () => {
    expect(welcomeHref("/duel/K7P2QX")).toBe("/welcome?next=%2Fduel%2FK7P2QX");
    expect(welcomeHref("/me?preview=1")).toBe("/welcome?next=%2Fme%3Fpreview%3D1");
  });

  it("바깥 주소·이상한 경로는 로비로 바꾼다(safeNextPath)", () => {
    expect(welcomeHref("https://evil.example")).toBe(WELCOME_PATH);
    expect(welcomeHref("//evil.example")).toBe(WELCOME_PATH);
    expect(welcomeHref("/\\evil")).toBe(WELCOME_PATH);
  });

  it("돌아갈 곳이 설정 화면 자신이면 로비로(무한 반복 방지)", () => {
    expect(welcomeHref("/welcome")).toBe(WELCOME_PATH);
    expect(welcomeHref("/welcome?next=%2Fme")).toBe(WELCOME_PATH);
  });
});

describe("nicknameSetupTarget (닉네임 없는 로그인 사용자 → 설정 화면)", () => {
  it("로그인했는데 닉네임이 없으면 지금 경로를 기억해 보낸다", () => {
    expect(nicknameSetupTarget(noNickname, "/duel/K7P2QX")).toBe("/welcome?next=%2Fduel%2FK7P2QX");
    expect(nicknameSetupTarget(noNickname, "/")).toBe("/welcome");
  });

  it("이미 설정 화면이면 보내지 않는다", () => {
    expect(nicknameSetupTarget(noNickname, "/welcome")).toBeNull();
    expect(nicknameSetupTarget(noNickname, "/welcome?next=%2Fme")).toBeNull();
  });

  it("로그인 콜백 처리 중에는 보내지 않는다", () => {
    expect(nicknameSetupTarget(noNickname, "/auth/callback?code=x")).toBeNull();
  });

  it("게스트·로그아웃·불러오는 중·데모·닉네임 있는 사용자는 보내지 않는다", () => {
    expect(nicknameSetupTarget({ status: "signedOut" }, "/")).toBeNull();
    expect(nicknameSetupTarget({ status: "loading" }, "/")).toBeNull();
    expect(nicknameSetupTarget({ status: "disabled" }, "/")).toBeNull();
    expect(nicknameSetupTarget(withNickname, "/duel")).toBeNull();
  });

  it("/welcome 으로 시작하는 다른 경로(/welcomeX)는 설정 화면이 아니다", () => {
    expect(nicknameSetupTarget(noNickname, "/welcomeback")).toBe("/welcome?next=%2Fwelcomeback");
  });
});

describe("welcomeReturnPath (저장 후 돌아갈 곳)", () => {
  it("안전한 같은 사이트 경로만, 아니면 로비", () => {
    expect(welcomeReturnPath("/duel/K7P2QX")).toBe("/duel/K7P2QX");
    expect(welcomeReturnPath(null)).toBe("/");
    expect(welcomeReturnPath("")).toBe("/");
    expect(welcomeReturnPath("https://evil.example")).toBe("/");
    expect(welcomeReturnPath("/welcome")).toBe("/");
    expect(welcomeReturnPath("/welcome?next=%2F")).toBe("/");
  });
});
