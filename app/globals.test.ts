import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * 화면 테마(시스템/라이트/다크)는 <html data-theme> 로 고른다.
 * 시스템 다크 블록(@media prefers-color-scheme: dark)과 직접 고른 다크 블록(:root[data-theme="dark"])이
 * 같은 값을 가져야 하므로 globals.css 를 읽어 짝을 맞춰 본다.
 */

type Block = { prelude: string; body: string };

const css = readFileSync(join(__dirname, "globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** 같은 깊이의 `머리 { 몸통 }` 블록들. 따옴표 안 중괄호는 globals.css 에 없다고 본다(data URL 은 %7B 로 인코딩) */
const blocks = (src: string): Block[] => {
  const out: Block[] = [];
  let depth = 0;
  let start = 0;
  let open = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === "{") {
      if (depth === 0) open = i;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const prelude = src.slice(start, open).split(";").pop() ?? "";
        out.push({ prelude: prelude.trim().replace(/\s+/g, " "), body: src.slice(open + 1, i) });
        start = i + 1;
      }
    } else if (ch === ";" && depth === 0) {
      start = i + 1;
    }
  }
  return out;
};

const declarations = (body: string): string[] =>
  body
    .split(";")
    .map((d) => d.trim().replace(/\s+/g, " ").replace(/\s*:\s*/, ": "))
    .filter(Boolean)
    .sort();

const SYSTEM_DARK = ':root:not([data-theme="light"])';
const MANUAL_DARK = ':root[data-theme="dark"]';
const isDarkMedia = (b: Block) => /^@media \(prefers-color-scheme: ?dark\)$/.test(b.prelude);

const top = blocks(css);
const systemDarkRules = top.filter(isDarkMedia).flatMap((m) => blocks(m.body));
const topRules = top.filter((b) => !b.prelude.startsWith("@"));

describe("globals.css 화면 테마", () => {
  it("시스템 다크 규칙이 있다(토큰·종이 결)", () => {
    expect(systemDarkRules.length).toBeGreaterThanOrEqual(3);
    expect(systemDarkRules.some((r) => declarations(r.body).some((d) => d.startsWith("--color-bg:")))).toBe(true);
  });

  it("시스템 다크 규칙은 모두 '라이트를 직접 고른 경우'를 뺀다", () => {
    for (const rule of systemDarkRules) {
      for (const selector of rule.prelude.split(",")) {
        expect(selector.trim().startsWith(SYSTEM_DARK), selector).toBe(true);
      }
    }
  });

  it("시스템 다크 규칙마다 직접 고른 다크 규칙이 같은 값으로 있다", () => {
    for (const rule of systemDarkRules) {
      const manualSelector = rule.prelude.split(SYSTEM_DARK).join(MANUAL_DARK);
      const twins = topRules.filter((r) => r.prelude === manualSelector);
      expect(
        twins.some((t) => JSON.stringify(declarations(t.body)) === JSON.stringify(declarations(rule.body))),
        manualSelector,
      ).toBe(true);
    }
  });

  it("직접 고른 다크 규칙이 시스템 쪽에 없는 값을 따로 갖지 않는다", () => {
    const manualRules = topRules.filter((r) => r.prelude.includes(MANUAL_DARK));
    expect(manualRules.length).toBe(systemDarkRules.length);
  });

  it("color-scheme: 기본 light, 다크(시스템·직접)는 dark", () => {
    const root = topRules.filter((r) => r.prelude === ":root").flatMap((r) => declarations(r.body));
    expect(root).toContain("color-scheme: light");
    const systemDark = systemDarkRules.filter((r) => r.prelude === SYSTEM_DARK).flatMap((r) => declarations(r.body));
    expect(systemDark).toContain("color-scheme: dark");
  });
});
