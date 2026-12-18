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
  it("소리 칸: 팩 고르기(끄기 포함)와 음량 슬라이더(5 단위)", () => {
    expect(html).toContain(">소리<");
    expect(html).toMatch(/aria-pressed="(true|false)"/);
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
  it("타건음 팩 6종 + 끄기를 고르는 버튼 묶음(눌림 상태 표시)", () => {
    const group = html.match(/<div[^>]*role="group"[^>]*aria-label="타건음"[^>]*>[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(group).not.toBe("");
    const chips = group.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(chips.map((c) => c.replace(/<[^>]+>/g, "").trim())).toEqual([
      "레트로",
      "구름",
      "나무",
      "물방울",
      "조약돌",
      "연필",
      "끄기",
    ]);
    for (const c of chips) {
      expect(c).toMatch(/type="button"/);
      expect(c).toMatch(/aria-pressed="(true|false)"/);
      expect(c).toContain("focus-visible:outline");
    }
    // 서버 렌더 기본값은 레트로, 나머지는 눌리지 않음
    expect(chips.map((c) => c.match(/aria-pressed="(true|false)"/)?.[1])).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
      "false",
      "false",
    ]);
    // 모바일 3열 그리드, 끄기는 한 줄 전체
    expect(group).toMatch(/class="[^"]*\bgrid-cols-3\b/);
    expect(chips[6]).toMatch(/class="[^"]*\bcol-span-3\b/);
  });
  it("미리듣기 버튼은 소리가 켜져 있으면(기본 레트로) 누를 수 있다", () => {
    const preview = html.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*미리듣기[\s\S]*?<\/button>/)?.[0] ?? "";
    expect(preview).toMatch(/type="button"/);
    expect(preview).not.toMatch(/\sdisabled=""/);
  });
  it("팩 버튼·미리듣기 버튼은 키캡 소리 처리기(.keycap)와 겹치지 않는다(이전 팩 소리·두 번 울림 방지)", () => {
    const group = html.match(/<div[^>]*role="group"[^>]*aria-label="타건음"[^>]*>[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(group).not.toMatch(/class="[^"]*\bkeycap\b/);
    const preview = html.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*미리듣기[\s\S]*?<\/button>/)?.[0] ?? "";
    expect(preview).not.toBe("");
    expect(preview).not.toMatch(/class="[^"]*\bkeycap\b/);
    expect(preview).toContain("focus-visible:outline");
  });
  it("금지 문구·효과를 쓰지 않는다", () => {
    expect(html).not.toContain("1:1");
    expect(html).not.toMatch(/backdrop-blur|gradient|shadow-glow|drop-shadow/);
  });
  it("미리보기면 내 정보 링크에 ?preview=1 을 붙인다", () => {
    const p = renderToStaticMarkup(<SettingsDialog id="s" preview onRequestClose={noop} />);
    expect(p).toContain('href="/me?preview=1"');
  });
});
