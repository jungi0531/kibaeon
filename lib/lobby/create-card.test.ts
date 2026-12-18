import { describe, expect, it } from "vitest";
import type { AuthState } from "@/lib/auth/state";
import type { Guest } from "@/lib/duel/identity";
import { CREATE_MODES, createCtaLabel, createIdentity, createIntro, GUEST_INTRO, MEMBER_INTRO, submittedNickname } from "./create-card";

const signedIn: AuthState = { status: "signedIn", userId: "u1", nickname: "관리자", preview: false, profileKnown: true };
const noNickname: AuthState = { status: "signedIn", userId: "u1", nickname: null, preview: false, profileKnown: true };
const profileUnknown: AuthState = { status: "signedIn", userId: "u1", nickname: null, preview: false, profileKnown: false };
const guest: Guest = { playerId: "p1", nickname: "손님" };

describe("방 만들기 안내 문구", () => {
  it("게스트(로그아웃·데모·불러오는 중)는 회원가입이 필요 없다는 안내까지", () => {
    for (const auth of [{ status: "signedOut" }, { status: "disabled" }, { status: "loading" }] as const) {
      expect(createIntro(auth)).toBe(GUEST_INTRO);
    }
    expect(GUEST_INTRO).toContain("회원가입은 필요 없어요");
  });

  it("로그인 사용자는 회원가입 문구 없이 간결하게(닉네임이 아직 없어도)", () => {
    expect(createIntro(signedIn)).toBe(MEMBER_INTRO);
    expect(createIntro(noNickname)).toBe(MEMBER_INTRO);
    expect(MEMBER_INTRO).toBe("방을 만들고 초대 링크를 친구에게 보내요.");
    expect(MEMBER_INTRO).not.toContain("회원가입");
  });
});

describe("방 만들기 닉네임 영역 상태", () => {
  it("로그인 상태나 게스트 저장소를 아직 모르면 loading", () => {
    expect(createIdentity({ status: "loading" }, guest)).toEqual({ kind: "loading" });
    expect(createIdentity({ status: "signedOut" }, undefined)).toEqual({ kind: "loading" });
    expect(createIdentity(signedIn, undefined)).toEqual({ kind: "loading" });
  });

  it("로그인 + 닉네임 있음 → profile(프로필 닉네임)", () => {
    expect(createIdentity(signedIn, guest)).toEqual({ kind: "profile", nickname: "관리자" });
    expect(createIdentity(signedIn, null)).toEqual({ kind: "profile", nickname: "관리자" });
  });

  it("로그인했지만 닉네임을 아직 안 정함 → setup(닉네임 정하기)", () => {
    expect(createIdentity(noNickname, guest)).toEqual({ kind: "setup" });
  });

  it("게스트는 저장된 닉네임(없으면 빈칸)으로 입력칸", () => {
    expect(createIdentity({ status: "signedOut" }, guest)).toEqual({ kind: "guest", initial: "손님" });
    expect(createIdentity({ status: "disabled" }, null)).toEqual({ kind: "guest", initial: "" });
  });

  it("프로필을 읽지 못한 로그인 사용자는 닉네임 설정으로 보내지 않고 게스트 입력칸", () => {
    expect(createIdentity(profileUnknown, guest)).toEqual({ kind: "guest", initial: "손님" });
  });
});

describe("방 만들기 버튼 라벨", () => {
  it("세 모드 모두 '○○ 방 만들기' 한 가지 톤", () => {
    expect(CREATE_MODES).toEqual(["duel", "battery", "quiz"]);
    expect(createCtaLabel("duel")).toBe("맞대결 방 만들기");
    expect(createCtaLabel("battery")).toBe("배터리 방 만들기");
    expect(createCtaLabel("quiz")).toBe("퀴즈 방 만들기");
    for (const m of CREATE_MODES) expect(createCtaLabel(m)).toMatch(/^\S+ 방 만들기$/);
    expect(CREATE_MODES.map(createCtaLabel).join()).not.toMatch(/1\s*:\s*1|1대1/);
  });
});

describe("방 만들기 제출 닉네임", () => {
  it("로그인 사용자는 폼 값과 상관없이 프로필 닉네임", () => {
    expect(submittedNickname({ kind: "profile", nickname: "관리자" }, "딴이름")).toBe("관리자");
    expect(submittedNickname({ kind: "profile", nickname: "관리자" }, null)).toBe("관리자");
  });

  it("게스트는 입력값을 다듬어 쓰고, 비었거나 문자열이 아니면 null", () => {
    expect(submittedNickname({ kind: "guest", initial: "" }, "  손   님  ")).toBe("손 님");
    expect(submittedNickname({ kind: "guest", initial: "" }, "   ")).toBeNull();
    expect(submittedNickname({ kind: "guest", initial: "" }, null)).toBeNull();
    expect(submittedNickname({ kind: "guest", initial: "" }, 3)).toBeNull();
  });

  it("불러오는 중·닉네임 설정 필요면 만들지 않는다", () => {
    expect(submittedNickname({ kind: "loading" }, "손님")).toBeNull();
    expect(submittedNickname({ kind: "setup" }, "손님")).toBeNull();
  });
});
