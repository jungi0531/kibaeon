import { describe, expect, it } from "vitest";
import { metadata } from "./page";
import { QUIZ_HOME_TITLE } from "@/lib/quiz/view";

describe("단어 퀴즈전 홈 문구", () => {
  it("혼자서도 할 수 있음이 제목·설명에 드러난다", () => {
    expect(QUIZ_HOME_TITLE).toBe("단어 퀴즈전 (혼자 또는 2~4명)");
    expect(String(metadata.description)).toContain("혼자");
    expect(String(metadata.description)).toContain("2~4명");
    expect(QUIZ_HOME_TITLE + String(metadata.description)).not.toMatch(/1:1|1대1|일대일/);
  });
});
