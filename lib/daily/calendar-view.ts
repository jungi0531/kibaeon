/**
 * 내 정보 · 필사 달력 (순수): 날짜별 기록, 보고 있는 달 요약, 보기 상태(달 옮기기·날짜 고르기), 상세 카드.
 * 화면(components/myroom/transcription-calendar.tsx)은 이 함수들을 부르고 그리기만 한다.
 */
import type { AuthState } from "@/lib/auth/state";
import { canGoNextMonth, monthOf } from "./calendar";
import { addDays, formatKoreanDate, getQuoteById, parseDateKey, shiftMonth, toDateKey } from "./date";
import type { DailyQuote } from "./quotes";
import type { DailyRecord } from "./records";

/** 날짜 → 기록. 잘못된 날짜는 빼고, 같은 날이 두 번 오면 먼저 온 기록을 쓴다 */
export const recordsByDate = (records: readonly DailyRecord[]): ReadonlyMap<string, DailyRecord> => {
  const map = new Map<string, DailyRecord>();
  for (const record of records) {
    if (parseDateKey(record.dateKst) && !map.has(record.dateKst)) map.set(record.dateKst, record);
  }
  return map;
};

const monthPrefix = (year: number, month: number): string => toDateKey(year, month, 1).slice(0, 8);

/** 그 달에 오늘까지 찍은 도장 날짜(오래된 순) */
const stampsInMonth = (stamped: Iterable<string>, year: number, month: number, todayKst: string): string[] => {
  const prefix = monthPrefix(year, month);
  return [...stamped].filter((d) => d.startsWith(prefix) && d <= todayKst && parseDateKey(d) !== null).sort();
};

/** 보고 있는 달에 필사한 날 수(미래·잘못된 날짜는 세지 않는다) */
export const monthStampCount = (stamped: ReadonlySet<string>, year: number, month: number, todayKst: string): number =>
  stampsInMonth(stamped, year, month, todayKst).length;

/** 보고 있는 달의 기본 선택일: 가장 최근 완료일. 없으면 null */
export const defaultSelectedDate = (stamped: ReadonlySet<string>, year: number, month: number, todayKst: string): string | null =>
  stampsInMonth(stamped, year, month, todayKst).at(-1) ?? null;

export interface CalendarViewState {
  year: number;
  month: number;
  /** 상세 카드로 펼친 날. 그 달에 도장이 없으면 null */
  selected: string | null;
}

export interface CalendarViewContext {
  stamped: ReadonlySet<string>;
  todayKst: string;
}

export type CalendarViewAction = { type: "prev" } | { type: "next" } | { type: "select"; dateKey: string };

const viewOfMonth = (year: number, month: number, ctx: CalendarViewContext): CalendarViewState => ({
  year,
  month,
  selected: defaultSelectedDate(ctx.stamped, year, month, ctx.todayKst),
});

/** 처음 보기: 오늘이 속한 달 + 그 달 가장 최근 완료일 */
export const initialCalendarView = (ctx: CalendarViewContext): CalendarViewState => {
  const today = monthOf(ctx.todayKst) ?? { year: 1970, month: 1 };
  return viewOfMonth(today.year, today.month, ctx);
};

/** 고를 수 있는 날: 보고 있는 달 안에서 오늘까지 도장을 찍은 날 */
const isSelectable = (state: CalendarViewState, dateKey: string, ctx: CalendarViewContext): boolean =>
  ctx.stamped.has(dateKey) && dateKey <= ctx.todayKst && dateKey.startsWith(monthPrefix(state.year, state.month)) && parseDateKey(dateKey) !== null;

/** 보기 상태 전이. 바뀌지 않으면 같은 객체를 돌려준다(다시 그리지 않게) */
export const reduceCalendarView = (
  state: CalendarViewState,
  action: CalendarViewAction,
  ctx: CalendarViewContext,
): CalendarViewState => {
  switch (action.type) {
    case "prev": {
      const prev = shiftMonth(state.year, state.month, -1);
      return viewOfMonth(prev.year, prev.month, ctx);
    }
    case "next": {
      if (!canGoNextMonth(state.year, state.month, ctx.todayKst)) return state;
      const next = shiftMonth(state.year, state.month, 1);
      return viewOfMonth(next.year, next.month, ctx);
    }
    case "select":
      return state.selected !== action.dateKey && isSelectable(state, action.dateKey, ctx) ? { ...state, selected: action.dateKey } : state;
  }
};

export interface TranscriptionDetail {
  dateKey: string;
  /** "2026년 12월 19일 토요일" */
  dateLabel: string;
  /** 지금 문장 모음에 없는 옛 문장이면 null(그날 문장으로 지어내지 않는다) */
  quote: DailyQuote | null;
  /** "지은이 · 출전" 또는 지은이. 문장이 없으면 빈 문자열 */
  byline: string;
}

const bylineOf = (quote: DailyQuote): string => (quote.source ? `${quote.author} · ${quote.source}` : quote.author);

/** 고른 날의 상세 카드. 기록이 없는 날·선택 없음이면 null */
export const transcriptionDetail = (
  dateKey: string | null,
  byDate: ReadonlyMap<string, DailyRecord>,
): TranscriptionDetail | null => {
  const record = dateKey ? byDate.get(dateKey) : undefined;
  if (!dateKey || !record) return null;
  const quote = getQuoteById(record.quoteId) ?? null;
  return { dateKey, dateLabel: formatKoreanDate(dateKey), quote, byline: quote ? bylineOf(quote) : "" };
};

/** 필사 달력 데이터를 어디서 가져올지 */
export type CalendarSource = "demo" | "loading" | "guest" | "preview" | "remote";

export const calendarSource = (auth: AuthState): CalendarSource => {
  switch (auth.status) {
    case "disabled":
      return "demo";
    case "loading":
      return "loading";
    case "signedOut":
      return "guest";
    case "signedIn":
      return auth.preview ? "preview" : "remote";
  }
};

/**
 * 달력 안 방향키로 옮겨 갈 날(고를 수 있는 도장 날만). 갈 곳이 없으면 null.
 * ←/→ 앞뒤 도장 날, ↑/↓ 한 주 앞뒤에서 가장 가까운 도장 날, Home/End 그 달 처음·마지막 도장 날.
 */
export const keyboardTarget = (state: CalendarViewState, key: string, ctx: CalendarViewContext): string | null => {
  const days = stampsInMonth(ctx.stamped, state.year, state.month, ctx.todayKst);
  const current = state.selected;
  if (days.length === 0 || !current) return null;
  const weekBefore = addDays(current, -7);
  const weekAfter = addDays(current, 7);
  switch (key) {
    case "ArrowLeft":
      return days.filter((d) => d < current).at(-1) ?? null;
    case "ArrowRight":
      return days.find((d) => d > current) ?? null;
    case "ArrowUp":
      return days.filter((d) => d <= weekBefore).at(-1) ?? null;
    case "ArrowDown":
      return days.find((d) => d >= weekAfter) ?? null;
    case "Home":
      return days[0] ?? null;
    case "End":
      return days.at(-1) ?? null;
    default:
      return null;
  }
};
