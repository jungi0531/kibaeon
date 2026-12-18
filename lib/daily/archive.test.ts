import { describe, expect, it } from "vitest";
import { archiveEntries } from "./archive";
import { DAILY_QUOTES } from "./quotes";

describe("archiveEntries", () => {
  it("기록을 최신순 문장 목록으로(모르는 문장 id 는 뺀다)", () => {
    const [a, b] = DAILY_QUOTES;
    const entries = archiveEntries([
      { dateKst: "2026-12-10", quoteId: a.id, completedAt: "" },
      { dateKst: "2026-12-19", quoteId: b.id, completedAt: "" },
      { dateKst: "2026-12-15", quoteId: "removed-quote", completedAt: "" },
    ]);
    expect(entries).toEqual([
      { dateKey: "2026-12-19", quote: b },
      { dateKey: "2026-12-10", quote: a },
    ]);
  });

  it("빈 기록이면 빈 목록", () => {
    expect(archiveEntries([])).toEqual([]);
  });
});
