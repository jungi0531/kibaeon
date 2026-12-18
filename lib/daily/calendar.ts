/** 출석 도장판 달력과 출석 통계 (순수) */
import { addDays, daysInMonth, parseDateKey, toDateKey, weekdayOf } from "./date";

export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export interface CalendarCell {
  dateKey: string;
  day: number;
  /** 보고 있는 달의 날인지(앞뒤 달로 채운 칸이면 false) */
  inMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  stamped: boolean;
}

const toSet = (dates: Iterable<string>): ReadonlySet<string> => (dates instanceof Set ? dates : new Set(dates));

/**
 * 일~토 7칸씩 끊은 달력 칸. 첫 주 앞과 마지막 주 뒤는 앞뒤 달 날짜로 채운다(4~6줄).
 * 날짜 키 문자열은 사전순 = 날짜순이라 오늘과 바로 비교한다.
 */
export const buildMonthGrid = (
  year: number,
  month: number,
  stampedDates: Iterable<string>,
  todayKst: string,
): CalendarCell[] => {
  const stamped = toSet(stampedDates);
  const first = toDateKey(year, month, 1);
  const leading = weekdayOf(first) ?? 0;
  const count = Math.ceil((leading + daysInMonth(year, month)) / 7) * 7;
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return Array.from({ length: count }, (_, i) => {
    const dateKey = addDays(first, i - leading);
    return {
      dateKey,
      day: parseDateKey(dateKey)?.day ?? 0,
      inMonth: dateKey.startsWith(prefix),
      isToday: dateKey === todayKst,
      isFuture: dateKey > todayKst,
      stamped: stamped.has(dateKey),
    };
  });
};

export interface AttendanceStats {
  /** 지금까지 도장을 찍은 날 수 */
  totalDays: number;
  /** 오늘이 속한 달에 찍은 날 수 */
  monthDays: number;
  /** 이어서 찍은 날 수. 오늘 아직 안 썼으면 어제까지를 센다(끊긴 걸로 보지 않는다) */
  currentStreak: number;
}

const streakFrom = (start: string, stamped: ReadonlySet<string>): number => {
  let count = 0;
  for (let day = start; stamped.has(day); day = addDays(day, -1)) count++;
  return count;
};

/** 중복·잘못된 날짜·미래 날짜는 세지 않는다 */
export const calculateAttendanceStats = (stampedDates: Iterable<string>, todayKst: string): AttendanceStats => {
  const valid = new Set([...stampedDates].filter((d) => parseDateKey(d) !== null && d <= todayKst));
  const monthPrefix = todayKst.slice(0, 8);
  const yesterday = addDays(todayKst, -1);
  const start = valid.has(todayKst) ? todayKst : valid.has(yesterday) ? yesterday : null;
  return {
    totalDays: valid.size,
    monthDays: [...valid].filter((d) => d.startsWith(monthPrefix)).length,
    currentStreak: start ? streakFrom(start, valid) : 0,
  };
};

/** 날짜 키의 년·월. 잘못된 키면 null */
export const monthOf = (dateKey: string): { year: number; month: number } | null => {
  const parts = parseDateKey(dateKey);
  return parts ? { year: parts.year, month: parts.month } : null;
};

/** 도장판 다음 달 버튼: 오늘이 속한 달까지만 */
export const canGoNextMonth = (year: number, month: number, todayKst: string): boolean => {
  const today = monthOf(todayKst);
  return today !== null && year * 12 + month < today.year * 12 + today.month;
};
