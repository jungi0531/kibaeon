import { describe, expect, it } from "vitest";
import { getDailyQuote, parseDateKey } from "./date";
import { previewDailyRecords } from "./preview";

const dates = (todayKst: string) => previewDailyRecords(todayKst).map((r) => r.dateKst);

describe("previewDailyRecords", () => {
  it("이번 달 1일~오늘 사이 6일 + 이전 달 몇 개, 최신순", () => {
    const list = dates("2026-12-19");
    const thisMonth = list.filter((d) => d.startsWith("2026-12-"));
    const prevMonth = list.filter((d) => d.startsWith("2026-11-"));
    expect(thisMonth).toHaveLength(6);
    expect(thisMonth.every((d) => d <= "2026-12-19" && d >= "2026-12-01")).toBe(true);
    expect(prevMonth.length).toBeGreaterThanOrEqual(3);
    expect(list).toEqual([...list].sort().reverse());
    expect(new Set(list).size).toBe(list.length);
  });

  it("오늘은 비워 둔다(오늘의 필사로 가는 길이 보이게)", () => {
    expect(dates("2026-12-19")).not.toContain("2026-12-19");
  });

  it("각 날의 문장은 그날의 실제 문장", () => {
    for (const r of previewDailyRecords("2026-12-19")) expect(r.quoteId).toBe(getDailyQuote(r.dateKst).id);
  });

  it("결정적: 같은 오늘이면 같은 결과", () => {
    expect(previewDailyRecords("2026-12-19")).toEqual(previewDailyRecords("2026-12-19"));
  });

  it("이번 달 지난 날이 적으면 가능한 만큼만(1일이면 이번 달 0개)", () => {
    expect(dates("2026-12-01").filter((d) => d.startsWith("2026-12-"))).toHaveLength(0);
    const third = dates("2026-12-03").filter((d) => d.startsWith("2026-12-"));
    expect(third.length).toBeGreaterThan(0);
    expect(third.length).toBeLessThanOrEqual(2);
    expect(third.every((d) => d < "2026-12-03")).toBe(true);
  });

  it("연 넘김: 1월이면 이전 달은 지난해 12월", () => {
    const list = dates("2027-01-10");
    expect(list.some((d) => d.startsWith("2026-12-"))).toBe(true);
    expect(list.every((d) => parseDateKey(d) !== null)).toBe(true);
  });

  it("2월처럼 짧은 이전 달에도 없는 날짜를 만들지 않는다", () => {
    expect(dates("2027-03-15").every((d) => parseDateKey(d) !== null)).toBe(true);
  });

  it("잘못된 오늘이면 빈 배열", () => {
    expect(previewDailyRecords("nope")).toEqual([]);
  });
});
