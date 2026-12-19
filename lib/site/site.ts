/** 사이트 주소·이름·검색 노출 설정 (순수). 메타데이터·사이트맵·robots 가 같이 쓴다 */

export const SITE_URL = "https://kibaeon.com";
export const SITE_HOST = "kibaeon.com";
export const SITE_NAME = "키배온";
export const SITE_TAGLINE = "친구와 실시간 타자 대결";
export const SITE_TITLE = `${SITE_NAME} · ${SITE_TAGLINE}`;
export const SITE_DESCRIPTION =
  "초대 링크 하나로 친구와 실시간 타자 대결을 해요. 회원가입 없이 닉네임만 정하면 바로 시작하고, 혼자 연습도 할 수 있어요.";

/** 사이트 안 경로 → 절대 주소. 루트는 끝에 / 를 붙이지 않는다 */
export const absoluteUrl = (path: string): string => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return normalized === "/" ? SITE_URL : `${SITE_URL}${normalized}`;
};

/** 검색 엔진에 알릴 공개 페이지. 방 코드 페이지(/duel/xxx)·닉네임 설정·내 정보(/me)는 넣지 않는다 */
export const SITEMAP_PATHS = ["/", "/practice", "/daily", "/wall", "/duel", "/privacy", "/feedback"] as const;

/** 크롤러가 들어가지 않을 경로: 방 코드 페이지, 로그인 뒤 닉네임 설정 */
export const ROBOTS_DISALLOW = ["/duel/", "/welcome"] as const;

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  changeFrequency?: "monthly" | "weekly";
  priority?: number;
}

export const sitemapEntries = (lastModified: Date): SitemapEntry[] =>
  SITEMAP_PATHS.map((path) => ({
    url: absoluteUrl(path),
    lastModified,
    changeFrequency: path === "/privacy" ? "monthly" : "weekly",
    priority: path === "/" ? 1 : path === "/privacy" ? 0.3 : 0.7,
  }));
