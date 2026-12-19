import { describe, expect, it } from "vitest";
import {
  calendarSource,
  defaultSelectedDate,
  initialCalendarView,
  keyboardTarget,
  monthStampCount,
  recordsByDate,
  reduceCalendarView,
  transcriptionDetail,
  type CalendarViewContext,
  type CalendarViewState,
} from "./calendar-view";
import { getDailyQuote } from "./date";
import type { DailyRecord } from "./records";

const rec = (dateKst: string, quoteId = getDailyQuote(dateKst).id): DailyRecord => ({ dateKst, quoteId, completedAt: "" });
const TODAY = "2026-12-19";

describe("recordsByDate", () => {
  it("날짜 → 기록. 잘못된 날짜는 뺀다", () => {
    const map = recordsByDate([rec("2026-12-18"), { dateKst: "2026-02-30", quoteId: "x", completedAt: "" }]);
    expect([...map.keys()]).toEqual(["2026-12-18"]);
    expect(map.get("2026-12-18")?.quoteId).toBe(getDailyQuote("2026-12-18").id);
  });

  it("같은 날이 두 번 오면 먼저 온 기록을 쓴다", () => {
    const map = recordsByDate([rec("2026-12-18", "laozi-8"), rec("2026-12-18", "laozi-64")]);
    expect(map.size).toBe(1);
    expect(map.get("2026-12-18")?.quoteId).toBe("laozi-8");
  });

  it("빈 입력", () => {
    expect(recordsByDate([]).size).toBe(0);
  });
});

describe("monthStampCount", () => {
  const stamped = new Set(["2026-12-01", "2026-12-18", "2026-12-25", "2026-11-30", "2025-12-05"]);

  it("보고 있는 달의 날만, 미래 날짜는 세지 않는다", () => {
    expect(monthStampCount(stamped, 2026, 12, TODAY)).toBe(2);
    expect(monthStampCount(stamped, 2026, 11, TODAY)).toBe(1);
    expect(monthStampCount(stamped, 2025, 12, TODAY)).toBe(1);
  });

  it("기록 없는 달은 0", () => {
    expect(monthStampCount(stamped, 2026, 10, TODAY)).toBe(0);
    expect(monthStampCount(new Set(), 2026, 12, TODAY)).toBe(0);
  });

  it("잘못된 날짜 키는 세지 않는다", () => {
    expect(monthStampCount(new Set(["2026-12-1", "2026-12-xx"]), 2026, 12, TODAY)).toBe(0);
  });
});

describe("defaultSelectedDate", () => {
  it("그 달의 가장 최근 완료일", () => {
    const stamped = new Set(["2026-12-03", "2026-12-17", "2026-12-09", "2026-11-30"]);
    expect(defaultSelectedDate(stamped, 2026, 12, TODAY)).toBe("2026-12-17");
    expect(defaultSelectedDate(stamped, 2026, 11, TODAY)).toBe("2026-11-30");
  });

  it("기록이 없으면 null", () => {
    expect(defaultSelectedDate(new Set(), 2026, 12, TODAY)).toBeNull();
    expect(defaultSelectedDate(new Set(["2026-11-30"]), 2026, 12, TODAY)).toBeNull();
  });

  it("미래 기록(시계가 어긋난 행)은 고르지 않는다", () => {
    expect(defaultSelectedDate(new Set(["2026-12-25", "2026-12-02"]), 2026, 12, TODAY)).toBe("2026-12-02");
    expect(defaultSelectedDate(new Set(["2026-12-25"]), 2026, 12, TODAY)).toBeNull();
  });

  it("오늘 찍었으면 오늘", () => {
    expect(defaultSelectedDate(new Set(["2026-12-19", "2026-12-18"]), 2026, 12, TODAY)).toBe(TODAY);
  });
});

describe("달력 보기 상태", () => {
  const ctx = (stamped: string[], todayKst = TODAY): CalendarViewContext => ({ stamped: new Set(stamped), todayKst });

  it("처음엔 오늘이 속한 달 + 그 달 가장 최근 완료일", () => {
    expect(initialCalendarView(ctx(["2026-12-10", "2026-12-15", "2026-11-02"]))).toEqual({ year: 2026, month: 12, selected: "2026-12-15" });
  });

  it("이번 달 기록이 없으면 선택 없음", () => {
    expect(initialCalendarView(ctx(["2026-11-02"]))).toEqual({ year: 2026, month: 12, selected: null });
  });

  it("오늘이 1일이고 아직 안 썼어도 안전하다", () => {
    expect(initialCalendarView(ctx(["2026-11-30"], "2026-12-01"))).toEqual({ year: 2026, month: 12, selected: null });
  });

  it("이전 달로 옮기면 그 달 기본 선택일로 다시 정한다", () => {
    const c = ctx(["2026-12-15", "2026-11-02", "2026-11-20"]);
    const next = reduceCalendarView(initialCalendarView(c), { type: "prev" }, c);
    expect(next).toEqual({ year: 2026, month: 11, selected: "2026-11-20" });
  });

  it("연 넘김: 1월 → 이전 달은 지난해 12월, 다시 다음 달은 1월", () => {
    const c = ctx(["2025-12-31"], "2026-01-05");
    const jan = initialCalendarView(c);
    expect(jan).toEqual({ year: 2026, month: 1, selected: null });
    const dec = reduceCalendarView(jan, { type: "prev" }, c);
    expect(dec).toEqual({ year: 2025, month: 12, selected: "2025-12-31" });
    expect(reduceCalendarView(dec, { type: "next" }, c)).toEqual({ year: 2026, month: 1, selected: null });
  });

  it("오늘이 속한 달에서 다음 달로는 못 간다(같은 상태 그대로)", () => {
    const c = ctx([]);
    const state = initialCalendarView(c);
    expect(reduceCalendarView(state, { type: "next" }, c)).toBe(state);
  });

  it("도장 찍은 날만 고를 수 있다", () => {
    const c = ctx(["2026-12-10", "2026-12-15", "2026-11-30"]);
    const state = initialCalendarView(c);
    expect(reduceCalendarView(state, { type: "select", dateKey: "2026-12-10" }, c).selected).toBe("2026-12-10");
    // 도장 없는 날, 앞뒤 달 칸, 미래, 잘못된 키는 무시
    for (const dateKey of ["2026-12-11", "2026-11-30", "2026-12-25", "nope"]) {
      expect(reduceCalendarView(state, { type: "select", dateKey }, c)).toBe(state);
    }
  });

  it("이미 고른 날을 다시 눌러도 그대로", () => {
    const c = ctx(["2026-12-15"]);
    const state: CalendarViewState = initialCalendarView(c);
    expect(reduceCalendarView(state, { type: "select", dateKey: "2026-12-15" }, c)).toBe(state);
  });
});

describe("transcriptionDetail", () => {
  it("날짜 라벨과 그날 필사한 문장", () => {
    const byDate = recordsByDate([rec("2026-12-19", "laozi-64")]);
    const detail = transcriptionDetail("2026-12-19", byDate);
    expect(detail).toEqual({
      dateKey: "2026-12-19",
      dateLabel: "2026년 12월 19일 토요일",
      quote: expect.objectContaining({ id: "laozi-64", author: "노자", source: "도덕경 64장" }),
      byline: "노자 · 도덕경 64장",
    });
  });

  it("출전이 없으면 지은이만", () => {
    const detail = transcriptionDetail("2026-12-19", recordsByDate([rec("2026-12-19", "original-slow-ink")]));
    expect(detail?.byline).toBe("키배온 오늘의 한 줄");
  });

  it("지금 문장 모음에 없는 옛 id 면 문장은 null(그날 문장으로 지어내지 않는다)", () => {
    const detail = transcriptionDetail("2026-12-19", recordsByDate([rec("2026-12-19", "retired-quote-01")]));
    expect(detail).toEqual({ dateKey: "2026-12-19", dateLabel: "2026년 12월 19일 토요일", quote: null, byline: "" });
  });

  it("기록이 없는 날이나 선택이 없으면 null", () => {
    const byDate = recordsByDate([rec("2026-12-19")]);
    expect(transcriptionDetail("2026-12-18", byDate)).toBeNull();
    expect(transcriptionDetail(null, byDate)).toBeNull();
  });
});

describe("calendarSource", () => {
  const signedIn = { status: "signedIn", userId: "u1", nickname: "준", profileKnown: true } as const;

  it("로그인 상태별 데이터 출처", () => {
    expect(calendarSource({ status: "disabled" })).toBe("demo");
    expect(calendarSource({ status: "loading" })).toBe("loading");
    expect(calendarSource({ status: "signedOut" })).toBe("guest");
    expect(calendarSource({ ...signedIn, preview: true })).toBe("preview");
    expect(calendarSource({ ...signedIn, preview: false })).toBe("remote");
  });
});

describe("keyboardTarget(달력 안 방향키)", () => {
  const ctx: CalendarViewContext = { stamped: new Set(["2026-12-02", "2026-12-05", "2026-12-12", "2026-12-16", "2026-11-30", "2026-12-25"]), todayKst: TODAY };
  const state: CalendarViewState = { year: 2026, month: 12, selected: "2026-12-12" };

  it("←/→ 는 앞뒤 도장 날, Home/End 는 그 달 처음·마지막 도장 날", () => {
    expect(keyboardTarget(state, "ArrowLeft", ctx)).toBe("2026-12-05");
    expect(keyboardTarget(state, "ArrowRight", ctx)).toBe("2026-12-16");
    expect(keyboardTarget(state, "Home", ctx)).toBe("2026-12-02");
    // 미래 기록(12-25)은 건너뛴다
    expect(keyboardTarget(state, "End", ctx)).toBe("2026-12-16");
  });

  it("↑/↓ 는 한 주 앞뒤에서 가장 가까운 도장 날", () => {
    expect(keyboardTarget(state, "ArrowUp", ctx)).toBe("2026-12-05");
    expect(keyboardTarget({ ...state, selected: "2026-12-05" }, "ArrowDown", ctx)).toBe("2026-12-12");
    expect(keyboardTarget({ ...state, selected: "2026-12-16" }, "ArrowDown", ctx)).toBeNull();
  });

  it("끝에서 더 가면 null(앞뒤 달 칸으로 넘어가지 않는다)", () => {
    expect(keyboardTarget({ ...state, selected: "2026-12-02" }, "ArrowLeft", ctx)).toBeNull();
    expect(keyboardTarget({ ...state, selected: "2026-12-16" }, "ArrowRight", ctx)).toBeNull();
  });

  it("모르는 키·선택 없음·도장 없는 달은 null", () => {
    expect(keyboardTarget(state, "Enter", ctx)).toBeNull();
    expect(keyboardTarget({ ...state, selected: null }, "ArrowLeft", ctx)).toBeNull();
    expect(keyboardTarget({ year: 2026, month: 10, selected: null }, "Home", ctx)).toBeNull();
  });
});
