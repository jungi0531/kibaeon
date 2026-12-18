import { describe, expect, it } from "vitest";
import { WEEKDAY_LABELS, buildMonthGrid, calculateAttendanceStats, canGoNextMonth, monthOf } from "./calendar";

describe("buildMonthGrid", () => {
  it("2026년 12월: 화요일 시작, 일~토 7칸씩 5줄", () => {
    const cells = buildMonthGrid(2026, 12, new Set(), "2026-12-19");
    expect(cells.length % 7).toBe(0);
    expect(cells.length).toBe(35);
    // 11월 29일(일)·30일(월)이 앞을 채운다
    expect(cells[0]).toMatchObject({ dateKey: "2026-11-29", day: 29, inMonth: false });
    expect(cells[1]).toMatchObject({ dateKey: "2026-11-30", inMonth: false });
    expect(cells[2]).toMatchObject({ dateKey: "2026-12-01", day: 1, inMonth: true });
    expect(cells.at(-1)).toMatchObject({ dateKey: "2027-01-02", inMonth: false });
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31);
  });

  it("2026년 2월: 일요일 시작·28일이면 꼭 4줄", () => {
    const cells = buildMonthGrid(2026, 2, new Set(), "2026-12-19");
    expect(cells).toHaveLength(28);
    expect(cells[0]).toMatchObject({ dateKey: "2026-02-01", inMonth: true });
  });

  it("윤년 2월은 29일까지", () => {
    const cells = buildMonthGrid(2028, 2, new Set(), "2028-02-10");
    expect(cells.filter((c) => c.inMonth).map((c) => c.day).at(-1)).toBe(29);
  });

  it("6줄이 필요한 달(2026년 8월: 토요일 시작, 31일)", () => {
    expect(buildMonthGrid(2026, 8, new Set(), "2026-12-19")).toHaveLength(42);
  });

  it("오늘·미래·도장 표시", () => {
    const cells = buildMonthGrid(2026, 12, new Set(["2026-12-18", "2026-12-19", "2026-11-30"]), "2026-12-19");
    const byKey = (k: string) => cells.find((c) => c.dateKey === k);
    expect(byKey("2026-12-19")).toMatchObject({ isToday: true, isFuture: false, stamped: true });
    expect(byKey("2026-12-18")).toMatchObject({ isToday: false, isFuture: false, stamped: true });
    expect(byKey("2026-12-20")).toMatchObject({ isToday: false, isFuture: true, stamped: false });
    // 앞 달 칸에도 도장 정보가 있다(보여 줄지는 화면이 정한다)
    expect(byKey("2026-11-30")).toMatchObject({ stamped: true, inMonth: false });
    expect(cells.filter((c) => c.isToday)).toHaveLength(1);
  });

  it("배열로 넘겨도 된다", () => {
    const cells = buildMonthGrid(2026, 12, ["2026-12-01"], "2026-12-19");
    expect(cells.find((c) => c.dateKey === "2026-12-01")?.stamped).toBe(true);
  });

  it("요일 머리글은 일~토", () => {
    expect(WEEKDAY_LABELS).toEqual(["일", "월", "화", "수", "목", "금", "토"]);
  });
});

describe("calculateAttendanceStats", () => {
  const today = "2026-12-19";

  it("기록이 없으면 모두 0", () => {
    expect(calculateAttendanceStats([], today)).toEqual({ totalDays: 0, monthDays: 0, currentStreak: 0 });
  });

  it("오늘까지 이어 쓰면 오늘부터 거꾸로 센다", () => {
    expect(calculateAttendanceStats(["2026-12-17", "2026-12-18", "2026-12-19"], today).currentStreak).toBe(3);
  });

  it("오늘 아직 안 썼으면 어제부터 센다(끊긴 걸로 보지 않는다)", () => {
    expect(calculateAttendanceStats(["2026-12-16", "2026-12-17", "2026-12-18"], today).currentStreak).toBe(3);
  });

  it("어제도 오늘도 없으면 0", () => {
    expect(calculateAttendanceStats(["2026-12-15", "2026-12-16", "2026-12-17"], today).currentStreak).toBe(0);
  });

  it("중간에 빈 날이 있으면 거기서 멈춘다", () => {
    expect(calculateAttendanceStats(["2026-12-15", "2026-12-17", "2026-12-18", "2026-12-19"], today).currentStreak).toBe(3);
  });

  it("달·연도·윤년 경계를 넘어 이어진다", () => {
    expect(calculateAttendanceStats(["2026-12-31", "2027-01-01"], "2027-01-01").currentStreak).toBe(2);
    expect(calculateAttendanceStats(["2028-02-28", "2028-02-29", "2028-03-01"], "2028-03-01").currentStreak).toBe(3);
  });

  it("중복·순서 뒤섞임·잘못된 값·미래 날짜는 세지 않는다", () => {
    const stats = calculateAttendanceStats(
      ["2026-12-19", "2026-11-02", "2026-12-19", "bad", "2026-12-18", "2026-12-25"],
      today,
    );
    expect(stats).toEqual({ totalDays: 3, monthDays: 2, currentStreak: 2 });
  });

  it("이번 달은 오늘이 속한 달만", () => {
    expect(calculateAttendanceStats(["2026-11-30", "2026-12-01", "2025-12-01"], today)).toMatchObject({ monthDays: 1, totalDays: 3 });
  });
});

describe("canGoNextMonth", () => {
  it("오늘이 속한 달보다 앞이면 다음 달로 갈 수 있다", () => {
    expect(canGoNextMonth(2026, 11, "2026-12-19")).toBe(true);
    expect(canGoNextMonth(2025, 12, "2026-01-05")).toBe(true);
  });
  it("오늘이 속한 달이거나 그 뒤면 못 간다", () => {
    expect(canGoNextMonth(2026, 12, "2026-12-19")).toBe(false);
    expect(canGoNextMonth(2027, 1, "2026-12-19")).toBe(false);
  });
});

describe("monthOf", () => {
  it("날짜 키의 년·월", () => {
    expect(monthOf("2026-12-19")).toEqual({ year: 2026, month: 12 });
  });
  it("잘못된 키면 null", () => {
    expect(monthOf("bad")).toBeNull();
  });
});
