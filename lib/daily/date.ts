/**
 * 한국 시간(KST, UTC+9) 날짜 도우미와 오늘의 문장 고르기 (순수).
 * 한국은 서머타임이 없어 언제나 UTC+9 다. 날짜 키는 "YYYY-MM-DD".
 * 날짜 계산은 모두 UTC 자정 기준 Date 로 해서 실행 환경의 시간대와 상관없이 같은 결과가 나온다.
 */
import { DAILY_QUOTES, type DailyQuote } from "./quotes";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export interface DateParts {
  year: number;
  /** 1~12 */
  month: number;
  day: number;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

export const toDateKey = (year: number, month: number, day: number): string => `${year}-${pad2(month)}-${pad2(day)}`;

/** 그 시각의 한국 날짜 키 */
export const getKstDateKey = (date: Date = new Date()): string =>
  new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);

export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** "YYYY-MM-DD" → 년·월·일. 형식이 틀리거나 없는 날짜(2월 30일 등)는 null */
export const parseDateKey = (key: string): DateParts | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
};

/** 1970-01-01 부터 센 날 수(그 이전은 음수). 잘못된 키는 null */
export const dayIndex = (key: string): number | null => {
  const parts = parseDateKey(key);
  return parts ? Math.round(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS) : null;
};

const fromDayIndex = (index: number): string => new Date(index * DAY_MS).toISOString().slice(0, 10);

/** 날짜 키에 delta 일을 더한다. 잘못된 키는 그대로 */
export const addDays = (key: string, delta: number): string => {
  const index = dayIndex(key);
  return index === null ? key : fromDayIndex(index + delta);
};

/** 요일 번호(0=일 ~ 6=토). 잘못된 키는 null */
export const weekdayOf = (key: string): number | null => {
  const index = dayIndex(key);
  // 1970-01-01 은 목요일(4)
  return index === null ? null : (((index + 4) % 7) + 7) % 7;
};

/** "2026년 12월 19일 토요일". 잘못된 키는 빈 문자열 */
export const formatKoreanDate = (key: string): string => {
  const parts = parseDateKey(key);
  const weekday = weekdayOf(key);
  if (!parts || weekday === null) return "";
  return `${parts.year}년 ${formatShortKoreanDate(key)}`;
};

/** "12월 19일 토요일". 잘못된 키는 빈 문자열 */
export const formatShortKoreanDate = (key: string): string => {
  const parts = parseDateKey(key);
  const weekday = weekdayOf(key);
  if (!parts || weekday === null) return "";
  return `${parts.month}월 ${parts.day}일 ${WEEKDAYS[weekday]}요일`;
};

/** 달 옮기기(month 1~12) */
export const shiftMonth = (year: number, month: number, delta: number): { year: number; month: number } => {
  const total = year * 12 + (month - 1) + delta;
  return { year: Math.floor(total / 12), month: (((total % 12) + 12) % 12) + 1 };
};

/**
 * 하루에 몇 칸씩 건너뛰며 고를지. 문장 수와 서로소여야 한 바퀴 안에 모든 문장이 한 번씩 나온다.
 * 1 이면 목록 순서 그대로라 비슷한 지은이가 이어질 수 있어 조금 섞는다.
 */
const ROTATION_STEP = 17;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

const rotationStep = (size: number): number => (size > 1 && gcd(ROTATION_STEP, size) === 1 ? ROTATION_STEP : 1);

/** 그날(한국 날짜)의 문장. 모두에게 같고, 한국 자정에 바뀐다. 잘못된 키는 첫 문장 */
export const getDailyQuote = (dateKey: string): DailyQuote => {
  const index = dayIndex(dateKey);
  if (index === null) return DAILY_QUOTES[0];
  const size = DAILY_QUOTES.length;
  const slot = (((index * rotationStep(size)) % size) + size) % size;
  return DAILY_QUOTES[slot];
};

export const getQuoteById = (id: string): DailyQuote | undefined => DAILY_QUOTES.find((q) => q.id === id);
