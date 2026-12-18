import { describe, expect, it } from "vitest";
import { summarize } from "@/lib/records/stats";
import { isValidProfileNickname } from "./profile-nickname";
import { PREVIEW_PROFILE, isPreviewEnabled, previewRecords, withPreview } from "./preview";

describe("isPreviewEnabled (스크린샷용 가짜 로그인)", () => {
  it("개발 환경 + ?preview=1 일 때만", () => {
    expect(isPreviewEnabled("development", "?preview=1")).toBe(true);
    expect(isPreviewEnabled("test", "?a=b&preview=1")).toBe(true);
  });

  it("프로덕션에서는 절대 켜지지 않는다", () => {
    expect(isPreviewEnabled("production", "?preview=1")).toBe(false);
    expect(isPreviewEnabled(undefined, "?preview=1")).toBe(false);
  });

  it("파라미터가 없거나 다른 값이면 꺼짐", () => {
    expect(isPreviewEnabled("development", "")).toBe(false);
    expect(isPreviewEnabled("development", "?preview=0")).toBe(false);
    expect(isPreviewEnabled("development", "?preview=true")).toBe(false);
  });
});

describe("미리보기 데이터", () => {
  it("닉네임 규칙을 지키는 프로필", () => {
    expect(isValidProfileNickname(PREVIEW_PROFILE.nickname)).toBe(true);
    expect(Object.keys(PREVIEW_PROFILE)).not.toContain("email");
  });

  it("20개 이상, 승·패·무·부전승·미완주가 모두 섞여 있다", () => {
    const records = previewRecords(Date.UTC(2026, 11, 17));
    expect(records.length).toBeGreaterThanOrEqual(20);
    const s = summarize(records);
    expect(s.wins).toBeGreaterThan(0);
    expect(s.losses).toBeGreaterThan(0);
    expect(s.draws).toBeGreaterThan(0);
    expect(s.forfeitWins).toBeGreaterThan(0);
    expect(records.some((r) => !r.finished)).toBe(true);
    // 최신순
    const times = records.map((r) => Date.parse(r.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it("같은 기준 시각이면 같은 데이터(결정적)", () => {
    expect(previewRecords(0)).toEqual(previewRecords(0));
  });
});

describe("withPreview (미리보기 중엔 링크에 ?preview=1 유지)", () => {
  it("미리보기가 아니면 그대로", () => {
    expect(withPreview("/me", false)).toBe("/me");
  });

  it("미리보기면 붙인다(이미 쿼리가 있으면 &)", () => {
    expect(withPreview("/me", true)).toBe("/me?preview=1");
    expect(withPreview("/practice?s=3", true)).toBe("/practice?s=3&preview=1");
    expect(withPreview("/me?preview=1", true)).toBe("/me?preview=1");
  });
});
