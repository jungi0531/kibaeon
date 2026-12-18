import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LivingCharacter } from "@/components/character/living-character";
import { CharacterPanel } from "./character-panel";

describe("로비 내 캐릭터 패널", () => {
  const html = renderToStaticMarkup(<CharacterPanel />);

  it("로그인 안 한 사람에게 '게스트' 표시를 하지 않는다", () => {
    expect(html).not.toContain("게스트");
  });
  it("캐릭터는 누를 수 있는 버튼(한국어 이름)", () => {
    expect(html).toMatch(/<button[^>]*type="button"[^>]*aria-label="내 캐릭터 [^"]+ 누르기"/);
  });
  it("누르면 키 소리를 낸다(lib/sound)", () => {
    const source = readFileSync(join(__dirname, "character-panel.tsx"), "utf8");
    expect(source).toMatch(/playKeySound/);
  });
});

describe("LivingCharacter", () => {
  it("onTap 이 없으면 버튼이 아니다(내 정보·환영 화면은 그대로)", () => {
    const html = renderToStaticMarkup(<LivingCharacter id="mieum" alt="내 캐릭터 미음이" sizes="96px" />);
    expect(html).not.toContain("<button");
    expect(html).toContain('alt="내 캐릭터 미음이"');
  });
  it("onTap 이 있으면 키보드로 누를 수 있는 버튼, 키캡 소리 처리기와는 겹치지 않는다", () => {
    const html = renderToStaticMarkup(
      <LivingCharacter id="mieum" alt="" sizes="96px" onTap={() => {}} tapLabel="내 캐릭터 미음이 누르기" />,
    );
    expect(html).toMatch(/<button[^>]*type="button"/);
    expect(html).toContain('aria-label="내 캐릭터 미음이 누르기"');
    expect(html).toContain("focus-visible:outline");
    expect(html).not.toMatch(/class="[^"]*\bkeycap\b/);
  });
});
