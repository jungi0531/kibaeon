import { describe, expect, it } from "vitest";
import { SETTINGS_SECTIONS, settingsHeadingId } from "./sections";

describe("설정 칸 목록", () => {
  it("지금은 소리 칸이 있다", () => {
    expect(SETTINGS_SECTIONS.map((s) => s.id)).toContain("sound");
    expect(SETTINGS_SECTIONS.find((s) => s.id === "sound")?.title).toBe("소리");
  });
  it("화면 테마 칸이 있고 소리 칸 아래에 온다", () => {
    const ids = SETTINGS_SECTIONS.map((s) => s.id);
    expect(SETTINGS_SECTIONS.find((s) => s.id === "theme")?.title).toBe("화면 테마");
    expect(ids.indexOf("theme")).toBeGreaterThan(ids.indexOf("sound"));
  });
  it("id 는 겹치지 않고 제목은 비어 있지 않다", () => {
    const ids = SETTINGS_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SETTINGS_SECTIONS) expect(s.title.trim().length).toBeGreaterThan(0);
  });
  it("제목 id 는 칸 id 로 만든다", () => {
    expect(settingsHeadingId("sound")).toBe("settings-sound");
    expect(settingsHeadingId("theme")).toBe("settings-theme");
  });
});
