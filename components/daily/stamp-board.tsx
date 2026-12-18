"use client";

import { useState } from "react";
import { ArrowLeftIcon } from "@/components/paper/icons";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import { WEEKDAY_LABELS, buildMonthGrid, calculateAttendanceStats, canGoNextMonth, monthOf, type CalendarCell } from "@/lib/daily/calendar";
import { formatShortKoreanDate, shiftMonth } from "@/lib/daily/date";
import { StampMark } from "./stamp-mark";

/** 이번 달 · 누적 · 연속. 벌주는 말 없이 따뜻하게 */
export function AttendanceSummary({ stamped, todayKst }: { stamped: ReadonlySet<string>; todayKst: string }) {
  const stats = calculateAttendanceStats(stamped, todayKst);
  const items = [
    { label: "이번 달", value: stats.monthDays },
    { label: "누적", value: stats.totalDays },
    { label: "연속", value: stats.currentStreak },
  ];
  return (
    <dl className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-base lg:text-lg" aria-label="출석 요약">
      {items.map((item, i) => (
        <div key={item.label} className="flex items-baseline gap-1">
          {i > 0 && (
            <span aria-hidden className="mr-1 text-muted">
              ·
            </span>
          )}
          <dt className="text-muted">{item.label}</dt>
          <dd className="font-semibold tabular-nums">{item.value}일</dd>
        </div>
      ))}
    </dl>
  );
}

/** 월간 출석 도장판(일~토). 앞뒤 달로 채운 칸은 흐리게, 오늘은 옅게 표시, 도장 찍은 날에는 작은 도장 */
export function StampBoard({ stamped, todayKst }: { stamped: ReadonlySet<string>; todayKst: string }) {
  const [view, setView] = useState(() => monthOf(todayKst) ?? { year: 1970, month: 1 });
  const cells = buildMonthGrid(view.year, view.month, stamped, todayKst);
  const nextOk = canGoNextMonth(view.year, view.month, todayKst);
  const move = (delta: number) => setView((v) => shiftMonth(v.year, v.month, delta));
  const navClass = silentKeycapClass("default", "sm", "w-10 px-0");

  return (
    <div className="flex flex-col gap-4">
      <AttendanceSummary stamped={stamped} todayKst={todayKst} />

      <div className="flex items-center justify-between gap-2">
        <button type="button" className={navClass} aria-label="이전 달" onClick={() => move(-1)}>
          <ArrowLeftIcon className="h-4 w-4" />
        </button>
        <p className="font-hand text-2xl font-bold" aria-live="polite">
          {view.year}년 {view.month}월
        </p>
        <button type="button" className={navClass} aria-label="다음 달" disabled={!nextOk} onClick={() => move(1)}>
          <ArrowLeftIcon className="h-4 w-4 rotate-180" />
        </button>
      </div>

      <div role="grid" aria-label={`${view.year}년 ${view.month}월 출석 도장판`} className="flex flex-col gap-1">
        <div role="row" className="grid grid-cols-7 gap-1">
          {WEEKDAY_LABELS.map((label, i) => (
            <span
              key={label}
              role="columnheader"
              className={`text-center text-sm ${i === 0 ? "text-danger" : "text-muted"}`}
            >
              {label}
            </span>
          ))}
        </div>
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <div key={row} role="row" className="grid grid-cols-7 gap-1">
            {cells.slice(row * 7, row * 7 + 7).map((cell) => (
              <DayCell key={cell.dateKey} cell={cell} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const cellLabel = (cell: CalendarCell): string =>
  `${formatShortKoreanDate(cell.dateKey)}${cell.isToday ? ", 오늘" : ""}${cell.stamped ? ", 출석 도장" : ""}`;

function DayCell({ cell }: { cell: CalendarCell }) {
  if (!cell.inMonth) return <span role="gridcell" aria-hidden className="aspect-square" />;
  return (
    <span
      role="gridcell"
      aria-label={cellLabel(cell)}
      aria-current={cell.isToday ? "date" : undefined}
      data-stamped={cell.stamped || undefined}
      className={`relative flex aspect-square items-start justify-start rounded-md border p-1 text-plain-xs font-sans tabular-nums lg:text-plain-sm ${
        cell.isToday ? "border-fg bg-accent/20 font-bold" : "border-border bg-surface"
      } ${cell.isFuture ? "text-muted/60" : "text-muted"}`}
    >
      <span aria-hidden>{cell.day}</span>
      {cell.stamped && (
        <StampMark size={64} className="absolute inset-0 m-auto h-[94%] w-[94%] -rotate-6" />
      )}
    </span>
  );
}
