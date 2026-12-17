import { describe, expect, it } from "vitest";
import { authCallbackUrl, callbackRedirectUrl, safeNextPath } from "./redirect";

describe("safeNextPath (OAuth 뒤 돌아갈 경로)", () => {
  it("같은 사이트의 절대 경로만 허용", () => {
    expect(safeNextPath("/me")).toBe("/me");
    expect(safeNextPath("/duel/K7P2QX?x=1#a")).toBe("/duel/K7P2QX?x=1#a");
  });

  it("없거나 비면 /", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath("")).toBe("/");
  });

  it("다른 사이트로 가는 값은 거절", () => {
    for (const bad of [
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "\\\\evil.com",
      "javascript:alert(1)",
      "evil.com",
      "/%5Cevil.com",
      "/\t/evil.com",
      " /me",
    ]) {
      expect(safeNextPath(bad), bad).toBe("/");
    }
  });

  it("너무 긴 값은 거절", () => {
    expect(safeNextPath(`/${"a".repeat(600)}`)).toBe("/");
  });

  it("콜백 경로 자체로 돌아가지 않는다", () => {
    expect(safeNextPath("/auth/callback?code=x")).toBe("/");
  });
});

describe("authCallbackUrl (signInWithOAuth redirectTo)", () => {
  it("origin/auth/callback?next=경로", () => {
    expect(authCallbackUrl("http://localhost:3000", "/duel/K7P2QX")).toBe(
      "http://localhost:3000/auth/callback?next=%2Fduel%2FK7P2QX",
    );
  });

  it("next 가 / 이거나 안전하지 않으면 생략", () => {
    expect(authCallbackUrl("https://kibaeon.vercel.app/", "/")).toBe("https://kibaeon.vercel.app/auth/callback");
    expect(authCallbackUrl("https://kibaeon.vercel.app", "//evil.com")).toBe("https://kibaeon.vercel.app/auth/callback");
  });
});

describe("callbackRedirectUrl (콜백 처리 후 이동할 주소)", () => {
  it("개발 환경은 요청 origin", () => {
    expect(callbackRedirectUrl({ origin: "http://localhost:3000", forwardedHost: "x.com", isDev: true, next: "/me" })).toBe(
      "http://localhost:3000/me",
    );
  });

  it("배포 환경은 x-forwarded-host 가 있으면 https 로 그 호스트", () => {
    expect(
      callbackRedirectUrl({ origin: "http://internal:3000", forwardedHost: "kibaeon.vercel.app", isDev: false, next: "/me" }),
    ).toBe("https://kibaeon.vercel.app/me");
  });

  it("x-forwarded-host 가 이상하면 무시하고 origin", () => {
    expect(
      callbackRedirectUrl({ origin: "https://kibaeon.vercel.app", forwardedHost: "evil.com/path", isDev: false, next: "/" }),
    ).toBe("https://kibaeon.vercel.app/");
    expect(callbackRedirectUrl({ origin: "https://kibaeon.vercel.app", forwardedHost: null, isDev: false, next: "/" })).toBe(
      "https://kibaeon.vercel.app/",
    );
  });
});
