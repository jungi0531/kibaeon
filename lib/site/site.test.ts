import { describe, expect, it } from "vitest";
import { SITE_TAGLINE, absoluteUrl, ROBOTS_DISALLOW, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL, SITEMAP_PATHS, sitemapEntries } from "./site";

describe("사이트 상수", () => {
  it("배포 주소는 끝에 / 가 없다", () => {
    expect(SITE_URL).toBe("https://kibaeon.com");
  });
  it("기본 제목에 사이트 이름이 들어 있다", () => {
    expect(SITE_NAME).toBe("키배온");
    expect(SITE_TAGLINE).toBe("친구와 실시간 타자 대결");
    expect(SITE_TITLE).toBe("키배온 · 친구와 실시간 타자 대결");
    expect(SITE_DESCRIPTION.length).toBeGreaterThan(10);
  });
});

describe("absoluteUrl", () => {
  it("루트는 끝에 / 없이", () => {
    expect(absoluteUrl("/")).toBe("https://kibaeon.com");
  });
  it("경로를 붙인다", () => {
    expect(absoluteUrl("/practice")).toBe("https://kibaeon.com/practice");
  });
  it("앞에 / 가 없어도 붙인다", () => {
    expect(absoluteUrl("privacy")).toBe("https://kibaeon.com/privacy");
  });
  it("빈 문자열은 루트", () => {
    expect(absoluteUrl("")).toBe("https://kibaeon.com");
  });
});

describe("사이트맵", () => {
  it("공개 페이지만 담는다", () => {
    expect(SITEMAP_PATHS).toEqual(["/", "/practice", "/daily", "/wall", "/duel", "/privacy", "/feedback"]);
  });
  it("방 페이지·닉네임 설정·내 정보는 없다", () => {
    for (const p of SITEMAP_PATHS) {
      expect(p.startsWith("/duel/")).toBe(false);
      expect(p).not.toBe("/welcome");
      expect(p).not.toBe("/me");
    }
  });
  it("실험 페이지(/lab)는 없다", () => {
    expect(SITEMAP_PATHS.some((p) => p.startsWith("/lab"))).toBe(false);
  });
  it("항목은 절대 주소이고 로비가 가장 높은 우선순위", () => {
    const entries = sitemapEntries(new Date("2026-12-17T00:00:00Z"));
    expect(entries.map((e) => e.url)).toEqual([
      "https://kibaeon.com",
      "https://kibaeon.com/practice",
      "https://kibaeon.com/daily",
      "https://kibaeon.com/wall",
      "https://kibaeon.com/duel",
      "https://kibaeon.com/privacy",
      "https://kibaeon.com/feedback",
    ]);
    expect(entries[0].priority).toBe(1);
    expect(entries.every((e) => e.lastModified?.toISOString() === "2026-12-17T00:00:00.000Z")).toBe(true);
    expect(entries.slice(1).every((e) => (e.priority ?? 0) < 1)).toBe(true);
  });
});

describe("robots", () => {
  it("방 코드 페이지와 닉네임 설정을 막는다", () => {
    expect(ROBOTS_DISALLOW).toEqual(["/duel/", "/welcome"]);
  });
});

describe("여러 명 대결을 위해 '1:1' 문구를 쓰지 않는다", () => {
  it("태그라인·제목·설명에 1:1 이 없다", () => {
    for (const text of [SITE_TAGLINE, SITE_TITLE, SITE_DESCRIPTION]) {
      expect(text).not.toMatch(/1\s*:\s*1|일대일|1대1/);
    }
  });
});

describe("나중에 영문 타자를 넣을 수 있게 소개 문구에 '한글'을 쓰지 않는다", () => {
  it("태그라인·제목·설명에 한글이 없다", () => {
    for (const text of [SITE_TAGLINE, SITE_TITLE, SITE_DESCRIPTION]) {
      expect(text).not.toContain("한글");
    }
  });
});
