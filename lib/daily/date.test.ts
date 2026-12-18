import { describe, expect, it } from "vitest";
import {
  addDays,
  daysInMonth,
  formatKoreanDate,
  formatShortKoreanDate,
  getDailyQuote,
  getKstDateKey,
  getQuoteById,
  parseDateKey,
  shiftMonth,
  toDateKey,
} from "./date";
import { DAILY_QUOTES } from "./quotes";

describe("getKstDateKey", () => {
  it("UTC 15:00 직전은 아직 그날, 15:00 부터는 한국 다음 날", () => {
    expect(getKstDateKey(new Date("2026-12-18T14:59:59.999Z"))).toBe("2026-12-18");
    expect(getKstDateKey(new Date("2026-12-18T15:00:00.000Z"))).toBe("2026-12-19");
  });

  it("한국 자정이 연도를 넘긴다", () => {
    expect(getKstDateKey(new Date("2026-12-31T14:59:59Z"))).toBe("2026-12-31");
    expect(getKstDateKey(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
  });

  it("한국 이른 아침은 UTC 로는 전날이어도 한국 날짜", () => {
    expect(getKstDateKey(new Date("2026-03-01T00:30:00+09:00"))).toBe("2026-03-01");
  });

  it("인자가 없으면 지금 시각", () => {
    expect(getKstDateKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("parseDateKey", () => {
  it("올바른 날짜", () => {
    expect(parseDateKey("2026-12-19")).toEqual({ year: 2026, month: 12, day: 19 });
  });

  it("윤년 2월 29일은 되고, 평년은 안 된다", () => {
    expect(parseDateKey("2028-02-29")).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseDateKey("2027-02-29")).toBeNull();
    expect(parseDateKey("2100-02-29")).toBeNull();
    expect(parseDateKey("2000-02-29")).not.toBeNull();
  });

  it("형식이 틀리거나 없는 날짜는 null", () => {
    for (const bad of ["", "2026-1-01", "2026/12/19", "2026-13-01", "2026-00-10", "2026-04-31", "abcd-ef-gh", "2026-12-19T00:00"]) {
      expect(parseDateKey(bad)).toBeNull();
    }
  });
});

describe("toDateKey · addDays · daysInMonth", () => {
  it("두 자리로 채운다", () => {
    expect(toDateKey(2026, 3, 7)).toBe("2026-03-07");
  });

  it("하루씩 앞뒤로(월·연도·윤년 경계)", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-19", 0)).toBe("2026-12-19");
  });

  it("달의 날 수", () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 4)).toBe(30);
  });
});

describe("formatKoreanDate", () => {
  it("년 월 일 요일", () => {
    expect(formatKoreanDate("2026-12-19")).toBe("2026년 12월 19일 토요일");
    expect(formatKoreanDate("2027-01-03")).toBe("2027년 1월 3일 일요일");
    expect(formatKoreanDate("2028-02-29")).toBe("2028년 2월 29일 화요일");
  });

  it("잘못된 키는 빈 문자열", () => {
    expect(formatKoreanDate("nope")).toBe("");
  });

  it("짧은 형식", () => {
    expect(formatShortKoreanDate("2026-12-05")).toBe("12월 5일 토요일");
    expect(formatShortKoreanDate("bad")).toBe("");
  });
});

describe("shiftMonth", () => {
  it("연도를 넘나든다", () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth(2026, 6, 0)).toEqual({ year: 2026, month: 6 });
    expect(shiftMonth(2026, 3, -15)).toEqual({ year: 2024, month: 12 });
    expect(shiftMonth(2026, 11, 14)).toEqual({ year: 2028, month: 1 });
  });
});

describe("getDailyQuote", () => {
  it("같은 날이면 늘 같은 문장(결정적)", () => {
    expect(getDailyQuote("2026-12-19")).toBe(getDailyQuote("2026-12-19"));
  });

  it("한국 자정에 바뀐다", () => {
    const before = getDailyQuote(getKstDateKey(new Date("2026-12-19T14:59:59Z")));
    const after = getDailyQuote(getKstDateKey(new Date("2026-12-19T15:00:00Z")));
    expect(before.id).not.toBe(after.id);
  });

  it("연이은 날에는 다른 문장이고, 한 바퀴 안에 모든 문장이 한 번씩 나온다", () => {
    const ids = Array.from({ length: DAILY_QUOTES.length }, (_, i) => getDailyQuote(addDays("2026-12-19", i)).id);
    expect(new Set(ids).size).toBe(DAILY_QUOTES.length);
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
  });

  it("한 바퀴 뒤에는 같은 문장으로 돌아온다", () => {
    expect(getDailyQuote(addDays("2026-12-19", DAILY_QUOTES.length)).id).toBe(getDailyQuote("2026-12-19").id);
  });

  it("1970년 이전 날짜도 음수 나머지 없이 문장을 고른다", () => {
    expect(DAILY_QUOTES).toContain(getDailyQuote("1969-12-31"));
  });

  it("잘못된 키여도 첫 문장으로 버틴다", () => {
    expect(getDailyQuote("bad")).toBe(DAILY_QUOTES[0]);
  });
});

describe("getQuoteById", () => {
  it("있는 id", () => {
    const q = DAILY_QUOTES[3];
    expect(getQuoteById(q.id)).toBe(q);
  });
  it("없는 id 는 undefined", () => {
    expect(getQuoteById("nope")).toBeUndefined();
    expect(getQuoteById("")).toBeUndefined();
  });
});
