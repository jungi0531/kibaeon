import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("혼자 연습 안내 문구", () => {
  const src = readFileSync(join(__dirname, "practice-client.tsx"), "utf8");

  it("틀린 글자 안내는 실제 화면(주황색 danger 토큰 + 밑줄)과 같다", () => {
    expect(src).toContain("틀린 글자는 주황색 밑줄로 표시돼요.");
    expect(src).not.toContain("빨간색으로 표시돼요");
  });
});
