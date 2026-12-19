import { describe, expect, it } from "vitest";
import { metadata } from "./page";

describe("/wall 메타데이터", () => {
  it("제목·설명·정식 주소", () => {
    expect(metadata.title).toBe("벽 뚫기");
    expect(String(metadata.description)).toContain("바른 표기");
    expect(metadata.alternates?.canonical).toBe("/wall");
    expect(String(metadata.description)).not.toMatch(/1\s*:\s*1|1대1|일대일/);
  });
});
