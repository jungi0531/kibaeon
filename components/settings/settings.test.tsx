import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "@/components/site-header";
import { SettingsDialog } from "./settings-dialog";

const noop = () => {};

describe("헤더", () => {
  const html = renderToStaticMarkup(<SiteHeader />);

  it("오른쪽 위에 내 정보(/me) 링크가 없다(설정 창 안에만)", () => {
    const bar = html.replace(/<dialog[\s\S]*<\/dialog>/, "");
    expect(bar).not.toContain('href="/me');
    // 로그인 상태 분기는 서버 렌더에서 보이지 않으므로 소스에서도 확인한다
    const source = readFileSync(join(__dirname, "..", "site-header.tsx"), "utf8");
    expect(source).not.toMatch(/["'`]\/me/);
  });
  it("소리 토글 대신 설정 버튼 하나", () => {
    expect(html).not.toContain("키 소리");
    expect(html).toMatch(/<button[^>]*aria-label="설정"/);
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/aria-controls="[^"]+"/);
    expect(html).toContain(">설정<");
  });
});

describe("설정 창", () => {
  const html = renderToStaticMarkup(<SettingsDialog id="settings" preview={false} onRequestClose={noop} />);

  it("접근 가능한 모달 대화상자", () => {
    expect(html).toMatch(/<dialog[^>]*id="settings"/);
    expect(html).toContain('aria-modal="true"');
    const labelled = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelled).toBeTruthy();
    expect(html).toMatch(new RegExp(`id="${labelled}"[^>]*>설정<`));
  });
  it("소리 칸: 켜짐/꺼짐 버튼과 음량 슬라이더(5 단위)", () => {
    expect(html).toContain(">소리<");
    expect(html).toMatch(/aria-pressed="(true|false)"/);
    expect(html).toMatch(/소리 (<!-- -->)?(켜짐|꺼짐)/);
    expect(html).toContain("음량");
    expect(html).toMatch(/<input[^>]*type="range"[^>]*step="5"/);
  });
  it("화면 테마 칸: 제목에 이어진 라디오 그룹과 시스템/라이트/다크", () => {
    expect(html).toMatch(/<h3[^>]*id="settings-theme"[^>]*>화면 테마</);
    expect(html).toMatch(/<div[^>]*role="radiogroup"[^>]*aria-labelledby="settings-theme"/);
    const radios = html.match(/<button[^>]*role="radio"[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(radios).toHaveLength(3);
    expect(radios.map((r) => r.replace(/<[^>]+>/g, "").trim())).toEqual(["시스템", "라이트", "다크"]);
    for (const r of radios) expect(r).toMatch(/<svg[^>]*aria-hidden="true"/);
  });
  it("서버 렌더 기본 선택은 시스템이고, 선택된 것만 Tab 으로 들어간다", () => {
    const radios = html.match(/<button[^>]*role="radio"[^>]*>/g) ?? [];
    const checked = radios.map((r) => r.match(/aria-checked="(true|false)"/)?.[1]);
    const tabIndex = radios.map((r) => r.match(/tabindex="(-?\d+)"/i)?.[1]);
    expect(checked).toEqual(["true", "false", "false"]);
    expect(tabIndex).toEqual(["0", "-1", "-1"]);
    expect(radios[0]).toContain('data-pressed="true"');
  });
  it("이모지 아이콘을 쓰지 않는다", () => {
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it("내 정보 링크와 닫기 버튼", () => {
    expect(html).toMatch(/<a[^>]*href="\/me"[^>]*>[\s\S]*?내 정보/);
    expect(html).toContain("닫기");
  });
  it("미리보기면 내 정보 링크에 ?preview=1 을 붙인다", () => {
    const p = renderToStaticMarkup(<SettingsDialog id="s" preview onRequestClose={noop} />);
    expect(p).toContain('href="/me?preview=1"');
  });
});
