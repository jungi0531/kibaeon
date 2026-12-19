import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AuthState } from "@/lib/auth/state";
import type { MeTabId } from "@/lib/myroom/tabs";
import { MeView } from "./me-view";
import { RecordsView } from "./records-section";

const noop = () => {};
const render = (tab: MeTabId) => renderToStaticMarkup(<MeView tab={tab} onSelect={noop} />);

const tabsOf = (html: string) => html.match(/<button[^>]*role="tab"[^>]*>[\s\S]*?<\/button>/g) ?? [];
const attr = (el: string, name: string) => el.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const textOf = (html: string) => html.replace(/<[^>]+>/g, "").trim();
/** 탭 패널 하나(중첩 div 를 세어 닫는 태그까지) */
const panelOf = (html: string, tab: MeTabId) => {
  const start = html.indexOf(`id="me-panel-${tab}"`);
  if (start < 0) return "";
  const open = html.lastIndexOf("<div", start);
  let depth = 0;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = open;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return html.slice(open, m.index + 6);
  }
  return "";
};
const openTag = (panel: string) => panel.match(/^<div[^>]*>/)?.[0] ?? "";

describe("내 정보 탭 구조", () => {
  const html = render("customize");

  it("제목 '내 정보'(h1) 하나 아래에 꾸미기 / 내 기록 탭", () => {
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>내 정보<\/h1>/);
    expect(html).toMatch(/role="tablist"[^>]*aria-label="내 정보"/);
    expect(tabsOf(html).map(textOf)).toEqual(["꾸미기", "내 기록"]);
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('role="tablist"'));
  });

  it("WAI-ARIA: aria-selected·aria-controls·roving tabindex, 패널은 aria-labelledby 로 탭을 가리킨다", () => {
    const [customize = "", records = ""] = tabsOf(html);
    expect(attr(customize, "id")).toBe("me-tab-customize");
    expect(attr(customize, "aria-selected")).toBe("true");
    expect(attr(customize, "aria-controls")).toBe("me-panel-customize");
    expect(attr(customize, "tabindex")).toBe("0");
    expect(attr(records, "id")).toBe("me-tab-records");
    expect(attr(records, "aria-selected")).toBe("false");
    expect(attr(records, "aria-controls")).toBe("me-panel-records");
    expect(attr(records, "tabindex")).toBe("-1");
    for (const t of ["customize", "records"] as const) {
      const tag = openTag(panelOf(html, t));
      expect(tag).toContain('role="tabpanel"');
      expect(attr(tag, "aria-labelledby")).toBe(`me-tab-${t}`);
    }
  });

  it("탭은 소리 없는 키캡이고 포커스 표시가 있다(360px 에서도 반씩 넓게, 누르기 편한 높이)", () => {
    for (const t of tabsOf(html)) {
      expect(t).toMatch(/type="button"/);
      expect(t).toContain("silentkey");
      expect(t).toContain("focus-visible:outline");
      expect(t).toContain("min-h-12");
    }
    expect(html).toMatch(/role="tablist"[^>]*class="[^"]*\bgrid-cols-2\b/);
  });

  it("기본은 꾸미기: 꾸미기 패널에 캐릭터 → 타건음, 내 기록 패널은 숨기고 아직 그리지 않는다(기록을 불러오지 않음)", () => {
    const customize = panelOf(html, "customize");
    const records = panelOf(html, "records");
    expect(openTag(customize)).not.toMatch(/\shidden=""/);
    expect(customize).toMatch(/<h2[^>]*id="myroom-character"[^>]*>내 캐릭터</);
    expect(customize).toMatch(/role="radiogroup"/);
    expect(customize).toMatch(/<h2[^>]*id="myroom-sound"[^>]*>타건음</);
    expect(customize).toMatch(/role="group"[^>]*aria-label="타건음"/);
    expect(customize.indexOf("myroom-character")).toBeLessThan(customize.indexOf("myroom-sound"));
    expect(openTag(records)).toMatch(/\shidden=""/);
    expect(records).not.toContain("myroom-records");
  });

  it("?tab=records 면 내 기록 패널만 그린다", () => {
    const view = render("records");
    const [customize = "", records = ""] = tabsOf(view);
    expect(attr(customize, "aria-selected")).toBe("false");
    expect(attr(records, "aria-selected")).toBe("true");
    expect(attr(records, "tabindex")).toBe("0");
    expect(panelOf(view, "records")).toMatch(/<h2[^>]*id="myroom-records"[^>]*>내 기록</);
    expect(openTag(panelOf(view, "customize"))).toMatch(/\shidden=""/);
    expect(panelOf(view, "customize")).not.toContain("myroom-character");
  });

  it("꾸미기 안 소제목(h3)은 캐릭터 고르기·닉네임이고, 고르기 묶음은 소제목으로 이름 붙는다", () => {
    const customize = panelOf(html, "customize");
    const h3 = customize.match(/<h3[^>]*>[\s\S]*?<\/h3>/g)?.map(textOf) ?? [];
    expect(h3).toEqual(["캐릭터 고르기", "닉네임 바꾸기"]);
    const labelledby = attr(customize.match(/<div[^>]*role="radiogroup"[^>]*>/)?.[0] ?? "", "aria-labelledby");
    expect(labelledby).toBeTruthy();
    expect(customize).toMatch(new RegExp(`<h3[^>]*id="${labelledby}"[^>]*>캐릭터 고르기`));
  });

  it("id 가 겹치지 않는다(어느 탭이든)", () => {
    for (const view of [html, render("records")]) {
      const ids = [...view.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const m of view.matchAll(/aria-(?:labelledby|controls)="([^"]+)"/g)) expect(ids).toContain(m[1]);
    }
  });

  it("옛 왼쪽 좁은 열(380px) 배치가 없고, 가운데 한 폭으로 놓는다", () => {
    expect(html).not.toContain("380px");
    expect(html).toMatch(/<main[^>]*class="[^"]*\bmx-auto\b[^"]*\blg:max-w-4xl\b/);
  });

  it("이모지·금지 문구·금지 효과를 쓰지 않는다", () => {
    for (const view of [html, render("records")]) {
      expect(view).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(view).not.toMatch(/1:1|1대1|일대일/);
      expect(view).not.toMatch(/backdrop-blur|gradient|shadow-glow|drop-shadow/);
    }
  });
});

describe("내 기록 탭(로그인 상태별)", () => {
  const view = (auth: AuthState) => renderToStaticMarkup(<RecordsView auth={auth} />);

  it("비로그인: 로그인하면 전적과 기록을 볼 수 있다는 안내 + 구글 로그인(벽 아님)", () => {
    const html = view({ status: "signedOut" });
    expect(html).toContain("로그인하면 전적과 기록을 볼 수 있어요");
    expect(html).toContain("구글로 로그인");
    expect(html).toContain('href="/practice"');
  });

  it("데모 모드: 로그인 기능이 없다는 안내, 로그인 버튼 없음", () => {
    const html = view({ status: "disabled" });
    expect(html).toContain("데모 모드에서는 로그인 기능이 없어요");
    expect(html).not.toContain("구글로 로그인");
  });

  it("확인 중: 불러오는 중", () => {
    expect(view({ status: "loading" })).toContain("불러오는 중");
  });

  it("내 기록 아래는 '필사 달력' 섹션(옛 '오늘의 필사 가기' 링크 카드는 없다)", () => {
    for (const status of ["signedOut", "disabled", "loading"] as const) {
      const html = view({ status });
      expect(html).toMatch(/<h2[^>]*id="myroom-calendar"[^>]*>필사 달력<\/h2>/);
      expect(html.indexOf("myroom-records")).toBeLessThan(html.indexOf("myroom-calendar"));
      expect(html).not.toContain("오늘의 필사 가기");
      expect(html).not.toContain("myroom-daily");
    }
  });

  it("게스트·데모는 필사 달력에서도 오늘의 필사로 가는 길, 게스트 로그인 버튼은 하나뿐", () => {
    const guest = view({ status: "signedOut" });
    expect(guest).toContain("로그인하면 필사한 날마다 도장이 찍히고");
    expect(guest).toContain('href="/daily"');
    expect(guest.match(/구글로 로그인/g)).toHaveLength(1);
    const demo = view({ status: "disabled" });
    expect(demo).toContain("데모 모드에서는 필사 기록이 저장되지 않아요");
    expect(demo).toContain('href="/daily"');
  });
});

describe("주소 동기화(app/me)", () => {
  const client = readFileSync(join(process.cwd(), "app", "me", "me-client.tsx"), "utf8");
  const page = readFileSync(join(process.cwd(), "app", "me", "page.tsx"), "utf8");

  it("?tab= 은 useSearchParams 로 읽어 lib 순수 함수로 해석하고, 바꿀 때는 history.pushState(새로고침 없이 뒤로가기 가능)", () => {
    expect(client).toContain("useSearchParams");
    expect(client).toContain("parseMeTab");
    expect(client).toContain("meTabSearch");
    expect(client).toContain("window.history.pushState");
  });

  it("요청 때 그려서 첫 화면부터 맞는 탭(useSearchParams Suspense 없이도 빌드 경고 없음)", () => {
    expect(page).toMatch(/export const dynamic = "force-dynamic"/);
  });
});
