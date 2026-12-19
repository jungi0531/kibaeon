import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_ME_TAB, type MeTabId } from "@/lib/myroom/tabs";
import { OFF } from "@/lib/sound";
import { MeView } from "./me-view";
import { SoundPackPicker, SoundPackSection } from "./sound-pack-section";

const noop = () => {};
const view = (pack: string, volume: number) =>
  renderToStaticMarkup(<SoundPackPicker settings={{ pack, volume }} onChoose={noop} onPreview={noop} />);

const groupOf = (html: string) => html.match(/<div[^>]*role="group"[^>]*aria-label="타건음"[^>]*>[\s\S]*?<\/div>/)?.[0] ?? "";
const chipsOf = (html: string) => groupOf(html).match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];
const previewOf = (html: string) => html.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*미리듣기[\s\S]*?<\/button>/)?.[0] ?? "";
const textOf = (html: string) => html.replace(/<[^>]+>/g, "").trim();

describe("내 정보 타건음 칸", () => {
  const html = renderToStaticMarkup(<SoundPackSection />);

  it("손글씨 제목 '타건음' 패널(MyRoomSection)", () => {
    expect(html).toMatch(/<h2[^>]*id="myroom-sound"[^>]*>타건음</);
    expect(html).toContain('aria-labelledby="myroom-sound"');
  });

  it("6종 타건음: 모바일 3×2, 데스크톱 6열 한 줄(서버 기본값 레트로만 눌림)", () => {
    const chips = chipsOf(html);
    expect(chips.map(textOf)).toEqual(["레트로", "구름", "나무", "물방울", "조약돌", "연필"]);
    expect(chips.map((c) => c.match(/aria-pressed="(true|false)"/)?.[1])).toEqual(["true", "false", "false", "false", "false", "false"]);
    expect(groupOf(html)).toMatch(/class="[^"]*\bgrid-cols-3\b/);
    expect(groupOf(html)).toMatch(/class="[^"]*\blg:grid-cols-6\b/);
    for (const c of chips) {
      expect(c).toMatch(/type="button"/);
      expect(c).toContain("focus-visible:outline");
      expect(c).toContain("min-w-0");
      expect(c).toContain("whitespace-nowrap");
    }
  });

  it("끄기 버튼은 없다(소리 켜기/끄기는 설정 창에서)", () => {
    expect(chipsOf(html).map(textOf)).not.toContain("끄기");
  });

  it("버튼은 소리 없는 키캡이라 전역 클릭음(.keycap)과 겹치지 않는다", () => {
    expect(groupOf(html)).not.toMatch(/class="[^"]*\bkeycap\b/);
    expect(previewOf(html)).not.toBe("");
    expect(previewOf(html)).not.toMatch(/class="[^"]*\bkeycap\b/);
    expect(previewOf(html)).toContain("focus-visible:outline");
  });

  it("기본(켜짐, 30%)이면 미리듣기를 누를 수 있고 안내 문구는 없다", () => {
    expect(previewOf(html)).not.toMatch(/\sdisabled=""/);
    expect(html).not.toContain("소리가 꺼져 있어요");
    expect(html).not.toContain("음량을 올리면");
  });

  it("이모지·금지 문구·금지 효과를 쓰지 않는다", () => {
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(html).not.toMatch(/1:1|1대1|일대일/);
    expect(html).not.toMatch(/backdrop-blur|gradient|shadow-glow|drop-shadow/);
  });
});

describe("타건음 고르기 화면(상태별)", () => {
  it("소리가 꺼져 있으면: 아무것도 눌리지 않고, 미리듣기 비활성, 안내 문구", () => {
    const html = view(OFF, 0.3);
    expect(chipsOf(html).every((c) => c.includes('aria-pressed="false"'))).toBe(true);
    expect(previewOf(html)).toMatch(/\sdisabled=""/);
    expect(html).toContain("소리가 꺼져 있어요. 타건음을 고르면 바로 켜져요.");
  });

  it("음량이 0% 면: 미리듣기 비활성, 안내 문구", () => {
    const html = view("pencil", 0);
    expect(chipsOf(html)[5]).toContain('aria-pressed="true"');
    expect(previewOf(html)).toMatch(/\sdisabled=""/);
    expect(html).toContain("설정에서 음량을 올리면 미리들을 수 있어요.");
  });

  it("고른 팩만 눌림 상태", () => {
    const html = view("water", 0.5);
    expect(chipsOf(html).map((c) => c.match(/aria-pressed="(true|false)"/)?.[1])).toEqual(["false", "false", "false", "true", "false", "false"]);
  });

  it("안내 문구는 화면 낭독기에 알린다(role=status)", () => {
    expect(view(OFF, 0.3)).toMatch(/role="status"/);
  });
});

describe("내 정보 페이지 배치", () => {
  const source = readFileSync(join(process.cwd(), "components", "myroom", "me-view.tsx"), "utf8");
  const tabs = (tab: MeTabId) => renderToStaticMarkup(<MeView tab={tab} onSelect={noop} />);

  it("가운데 꾸미기 / 내 기록 두 탭이고, 기본은 꾸미기", () => {
    const html = tabs(DEFAULT_ME_TAB);
    expect(DEFAULT_ME_TAB).toBe("customize");
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>꾸미기</);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="false"[^>]*>내 기록</);
  });

  it("꾸미기 탭 안에 캐릭터(닉네임 포함) 다음 타건음 칸", () => {
    const html = tabs("customize");
    const panel = html.slice(html.indexOf('id="me-panel-customize"'), html.indexOf('id="me-panel-records"'));
    expect(panel).toContain('id="myroom-character"');
    expect(panel).toContain("닉네임 바꾸기");
    expect(panel).toContain('id="myroom-sound"');
    expect(panel.indexOf('id="myroom-character"')).toBeLessThan(panel.indexOf('id="myroom-sound"'));
    expect(panel).not.toContain('id="myroom-records"');
  });

  it("내 기록 탭 안에 기록 칸", () => {
    const html = tabs("records");
    expect(html.slice(html.indexOf('id="me-panel-records"'))).toContain('id="myroom-records"');
  });

  it("옛 왼쪽 열 배치(CharacterSection·NicknameSection·SoundPackSection 나란히 + 오른쪽 기록)가 없다", () => {
    expect(source).not.toContain("<NicknameSection />");
    expect(source).not.toContain("380px");
  });

  it("상단 주석이 최신이다(키 소리를 설정 창으로 옮겼다는 옛 설명 없음)", () => {
    expect(source).not.toContain("키 소리는 헤더의");
    expect(source).not.toContain("왼쪽 줄");
    expect(source).toContain("타건음");
  });
});
