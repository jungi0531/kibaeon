/**
 * ?preview=1(개발용 가짜 로그인)에서 보여 줄 필사 기록 (순수).
 * 서버에 묻지 않고, 오늘(한국 날짜)을 기준으로 늘 같은 날짜에 도장을 찍는다.
 * 각 날의 문장은 그날의 실제 문장이라 달력에서 날짜를 누르면 진짜 문장이 펼쳐진다.
 */
import { addDays, daysInMonth, getDailyQuote, parseDateKey, shiftMonth, toDateKey } from "./date";
import type { DailyRecord } from "./records";

/** 이번 달: 오늘에서 며칠 전인지. 오늘은 비워 둬서 "오늘의 필사 하러 가기"가 보이게 한다 */
const THIS_MONTH_OFFSETS = [1, 2, 3, 5, 8, 12] as const;
/** 이전 달: 날짜(짧은 달이면 그 달 마지막 날로 줄인다) */
const PREV_MONTH_DAYS = [4, 9, 10, 17, 23, 28] as const;

/** 그날 한국 시각 밤 9시 반(UTC 12:30)에 끝낸 것으로 */
const completedAtOf = (dateKey: string): string => `${dateKey}T12:30:00.000Z`;

const recordOf = (dateKst: string): DailyRecord => ({
  dateKst,
  quoteId: getDailyQuote(dateKst).id,
  completedAt: completedAtOf(dateKst),
});

/** 미리보기 기록(최신순). 잘못된 오늘이면 빈 배열 */
export const previewDailyRecords = (todayKst: string): DailyRecord[] => {
  const today = parseDateKey(todayKst);
  if (!today) return [];
  const monthPrefix = todayKst.slice(0, 8);
  const thisMonth = THIS_MONTH_OFFSETS.map((offset) => addDays(todayKst, -offset)).filter((d) => d.startsWith(monthPrefix));
  const prev = shiftMonth(today.year, today.month, -1);
  const lastDay = daysInMonth(prev.year, prev.month);
  const prevMonth = PREV_MONTH_DAYS.map((day) => toDateKey(prev.year, prev.month, Math.min(day, lastDay)));
  const unique = [...new Set([...thisMonth, ...prevMonth])].sort().reverse();
  return unique.map(recordOf);
};
