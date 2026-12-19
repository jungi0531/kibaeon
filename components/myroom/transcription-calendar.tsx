"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { StampMark } from "@/components/daily/stamp-mark";
import { useKstToday } from "@/components/daily/use-kst-today";
import { ArrowLeftIcon, PencilIcon } from "@/components/paper/icons";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import { focus } from "@/components/ui";
import { withPreview } from "@/lib/auth/preview";
import type { AuthState } from "@/lib/auth/state";
import { WEEKDAY_LABELS, buildMonthGrid, calculateAttendanceStats, canGoNextMonth, type CalendarCell } from "@/lib/daily/calendar";
import {
  calendarSource,
  initialCalendarView,
  keyboardTarget,
  monthStampCount,
  recordsByDate,
  reduceCalendarView,
  transcriptionDetail,
  type CalendarViewAction,
  type CalendarViewContext,
  type TranscriptionDetail,
} from "@/lib/daily/calendar-view";
import { formatShortKoreanDate } from "@/lib/daily/date";
import { previewDailyRecords } from "@/lib/daily/preview";
import { loadDailyRecords, type DailyRecord } from "@/lib/daily/records";
import { MyRoomSection } from "./section";

const SECTION_ID = "myroom-calendar";
const MONTH_ID = "myroom-calendar-month";
/** 하이드레이션 전·불러오는 중에 자리를 잡아 둘 줄 수(대부분의 달이 5줄) */
const PLACEHOLDER_ROWS = 5;

export type CalendarData =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "demo" }
  | { kind: "error" }
  | { kind: "ready"; records: readonly DailyRecord[] };

/** 내 기록 탭 · 필사 달력: 로그인 상태로 기록을 가져와 그리기만 하는 View 에 넘긴다 */
export function TranscriptionCalendarSection({ auth }: { auth: AuthState }) {
  const todayKst = useKstToday();
  const { data, retry } = useCalendarData(auth, todayKst);
  const preview = auth.status === "signedIn" && auth.preview;
  return <TranscriptionCalendarView data={data} todayKst={todayKst} preview={preview} onRetry={retry} />;
}

interface RemoteResult {
  key: string;
  records: readonly DailyRecord[] | null;
}

/**
 * 기록 출처: 게스트·데모는 묻지 않고, 미리보기는 샘플, 로그인은 daily_transcriptions(실패는 구분해 다시 시도).
 * 결과는 "누구의 몇 번째 시도"인지 키로 묶어 두어 다른 사용자·이전 시도의 결과가 섞이지 않는다.
 */
function useCalendarData(auth: AuthState, todayKst: string | null): { data: CalendarData; retry: () => void } {
  const source = calendarSource(auth);
  const userId = source === "remote" && auth.status === "signedIn" ? auth.userId : null;
  const [attempt, setAttempt] = useState(0);
  const [remote, setRemote] = useState<RemoteResult | null>(null);
  const key = `${userId}:${attempt}`;

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void loadDailyRecords(userId).then((result) => {
      if (alive) setRemote({ key, records: result.ok ? result.records : null });
    });
    return () => {
      alive = false;
    };
  }, [userId, key]);

  const previewRecords = useMemo(() => (source === "preview" && todayKst ? previewDailyRecords(todayKst) : null), [source, todayKst]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const data = ((): CalendarData => {
    switch (source) {
      case "demo":
        return { kind: "demo" };
      case "guest":
        return { kind: "guest" };
      case "loading":
        return { kind: "loading" };
      case "preview":
        return previewRecords ? { kind: "ready", records: previewRecords } : { kind: "loading" };
      case "remote":
        if (remote?.key !== key) return { kind: "loading" };
        return remote.records ? { kind: "ready", records: remote.records } : { kind: "error" };
    }
  })();
  return { data, retry };
}

/** 필사 달력(그리기만). 오늘(KST)을 모르면(하이드레이션 전) 달력 자리만 잡아 둔다 */
export function TranscriptionCalendarView({
  data,
  todayKst,
  preview,
  onRetry,
}: {
  data: CalendarData;
  todayKst: string | null;
  preview: boolean;
  onRetry: () => void;
}) {
  const dailyHref = withPreview("/daily", preview);
  return (
    <MyRoomSection id={SECTION_ID} title="필사 달력" description="따라 쓴 날마다 도장이 하나씩 쌓여요. 날짜를 누르면 그날 쓴 문장을 다시 읽을 수 있어요.">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 lg:max-w-lg">
        <CalendarBody data={data} todayKst={todayKst} dailyHref={dailyHref} onRetry={onRetry} />
      </div>
    </MyRoomSection>
  );
}

function CalendarBody({
  data,
  todayKst,
  dailyHref,
  onRetry,
}: {
  data: CalendarData;
  todayKst: string | null;
  dailyHref: string;
  onRetry: () => void;
}) {
  if (data.kind === "error") {
    return (
      <Hint>
        <p>필사 기록을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
        <Keycap size="sm" onClick={onRetry}>
          다시 시도
        </Keycap>
      </Hint>
    );
  }
  if (data.kind === "guest" || data.kind === "demo") {
    return (
      <>
        {todayKst ? <CalendarBoard records={[]} todayKst={todayKst} showSummary={false} /> : <CalendarPlaceholder summary={false} />}
        <Hint>
          <p>
            {data.kind === "guest"
              ? "로그인하면 필사한 날마다 도장이 찍히고, 날짜를 눌러 그날 문장을 다시 볼 수 있어요."
              : "데모 모드에서는 필사 기록이 저장되지 않아요. 오늘의 필사는 그대로 해 볼 수 있어요."}
          </p>
          <DailyKeycapLink href={dailyHref} />
        </Hint>
      </>
    );
  }
  if (data.kind === "loading" || !todayKst) {
    return (
      <>
        <CalendarPlaceholder />
        <p role="status" className="text-center text-sm text-muted">
          필사 기록을 불러오는 중…
        </p>
      </>
    );
  }
  return <CalendarBoard records={data.records} todayKst={todayKst} dailyHref={dailyHref} showSummary />;
}

/**
 * 달력 + 고른 날 카드. 보기 상태(보고 있는 달·고른 날)는 lib 순수 함수로만 바꾼다.
 * dailyHref 가 없으면(게스트·데모) 카드·빈 상태 자리를 그리지 않는다(바깥에서 안내한다).
 */
function CalendarBoard({
  records,
  todayKst,
  dailyHref,
  showSummary,
}: {
  records: readonly DailyRecord[];
  todayKst: string;
  dailyHref?: string;
  showSummary: boolean;
}) {
  const byDate = useMemo(() => recordsByDate(records), [records]);
  const ctx = useMemo<CalendarViewContext>(() => ({ stamped: new Set(byDate.keys()), todayKst }), [byDate, todayKst]);
  const [view, setView] = useState(() => initialCalendarView(ctx));
  const gridRef = useRef<HTMLDivElement>(null);
  const dispatch = (action: CalendarViewAction) => setView((v) => reduceCalendarView(v, action, ctx));

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = keyboardTarget(view, e.key, ctx);
    if (!target) return;
    e.preventDefault();
    dispatch({ type: "select", dateKey: target });
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${target}"]`)?.focus();
  };

  const cells = buildMonthGrid(view.year, view.month, ctx.stamped, todayKst);
  const detail = transcriptionDetail(view.selected, byDate);
  const todayDone = ctx.stamped.has(todayKst);
  const navClass = silentKeycapClass("default", "sm", "w-10 shrink-0 px-0");

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <button type="button" className={navClass} aria-label="이전 달" onClick={() => dispatch({ type: "prev" })}>
            <ArrowLeftIcon className="h-4 w-4" />
          </button>
          <h3 id={MONTH_ID} aria-live="polite" className="font-hand text-2xl font-bold lg:text-3xl">
            {view.year}년 {view.month}월
          </h3>
          <button
            type="button"
            className={navClass}
            aria-label="다음 달"
            disabled={!canGoNextMonth(view.year, view.month, todayKst)}
            onClick={() => dispatch({ type: "next" })}
          >
            <ArrowLeftIcon className="h-4 w-4 rotate-180" />
          </button>
        </div>
        {showSummary && <CalendarSummary ctx={ctx} year={view.year} month={view.month} />}
      </div>

      <div ref={gridRef} role="grid" aria-labelledby={MONTH_ID} onKeyDown={onGridKeyDown} className="flex flex-col gap-0.5 sm:gap-1.5">
        <WeekdayRow />
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <div key={row} role="row" className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
            {cells.slice(row * 7, row * 7 + 7).map((cell) => (
              <div key={cell.dateKey} role="gridcell" className="min-w-0">
                {cell.inMonth && (
                  <DayButton cell={cell} selected={cell.dateKey === view.selected} onSelect={(dateKey) => dispatch({ type: "select", dateKey })} />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      {dailyHref &&
        (detail ? (
          <>
            <DetailCard detail={detail} />
            <Link href={dailyHref} className={`${quietLinkClass} self-center`}>
              <PencilIcon className="h-4 w-4" />
              {todayDone ? "오늘의 필사 보기" : "오늘의 필사 하러 가기"}
            </Link>
          </>
        ) : (
          <Hint>
            <p>이 달에는 아직 찍은 도장이 없어요. 한 줄씩 따라 쓰면 여기에 도장이 쌓여요.</p>
            {todayDone ? (
              <Link href={dailyHref} className={quietLinkClass}>
                오늘의 필사 보기
              </Link>
            ) : (
              <DailyKeycapLink href={dailyHref} />
            )}
          </Hint>
        ))}
    </>
  );
}

const quietLinkClass = `inline-flex items-center gap-1.5 rounded-md px-1 text-sm text-muted underline decoration-border decoration-2 underline-offset-4 hover:text-fg hover:decoration-fg ${focus}`;

function DailyKeycapLink({ href }: { href: string }) {
  return (
    <KeycapLink href={href} size="sm" className="gap-2">
      <PencilIcon className="h-4 w-4" />
      오늘의 필사 하러 가기
    </KeycapLink>
  );
}

/** 잔잔한 안내 칸(빈 상태·게스트·데모·실패) */
function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-border px-4 py-5 text-center text-sm text-muted break-keep lg:text-base">
      {children}
    </div>
  );
}

/** "12월 3일 · 누적 11일 · 연속 3일". 연속은 이어 쓰는 중일 때만 */
function CalendarSummary({ ctx, year, month }: { ctx: CalendarViewContext; year: number; month: number }) {
  const stats = calculateAttendanceStats(ctx.stamped, ctx.todayKst);
  const items = [
    { label: `${month}월`, value: monthStampCount(ctx.stamped, year, month, ctx.todayKst) },
    { label: "누적", value: stats.totalDays },
    ...(stats.currentStreak > 0 ? [{ label: "연속", value: stats.currentStreak }] : []),
  ];
  return (
    <dl aria-label="필사 요약" className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 text-sm lg:text-base">
      {items.map((item, i) => (
        <div key={item.label} className="flex items-baseline gap-1">
          {i > 0 && (
            <span aria-hidden className="mr-1 text-border">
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

function WeekdayRow() {
  return (
    <div role="row" className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
      {WEEKDAY_LABELS.map((label, i) => (
        <span key={label} role="columnheader" className={`pb-1 text-center text-xs lg:text-sm ${i === 0 ? "text-danger" : "text-muted"}`}>
          {label}
        </span>
      ))}
    </div>
  );
}

const dayLabel = (cell: CalendarCell): string =>
  [formatShortKoreanDate(cell.dateKey), cell.isToday && "오늘", cell.stamped && !cell.isFuture && "필사함"].filter(Boolean).join(", ");

/**
 * 날짜 칸: 숫자는 왼쪽 위 작은 글씨, 도장은 오른쪽 아래에 비스듬히.
 * 모바일은 칸이 좁아(360px 에서 약 39px) 정사각 칸에서는 도장을 키우면 두 자리 숫자와 겹친다.
 * 그래서 모바일 칸은 세로로 조금 긴 4:5 로 두고 숫자 줄 아래에 도장을 칸 너비의 80% 로 크게 찍는다.
 * sm 이상은 정사각 칸에 64%(칸이 넉넉해 둥근 도장의 빈 왼쪽 위 모서리에 숫자가 들어간다).
 * 고른 날: 잉크 테두리 + 옅은 호박색 바탕 / 오늘: 오른쪽 위 작은 호박색 점(+ 고르지 않았으면 호박색 테두리) / 미래: 점선·흐리게.
 */
function DayButton({ cell, selected, onSelect }: { cell: CalendarCell; selected: boolean; onSelect: (dateKey: string) => void }) {
  const stamped = cell.stamped && !cell.isFuture;
  const tone = selected
    ? "border-fg bg-accent/20 text-fg"
    : cell.isToday
      ? "border-accent bg-surface text-fg"
      : stamped
        ? "border-border bg-surface text-fg hover:border-muted"
        : cell.isFuture
          ? "border-dashed border-border/70 bg-transparent text-muted/50"
          : "border-border/60 bg-surface/50 text-muted";
  return (
    <button
      type="button"
      data-date={cell.dateKey}
      data-future={cell.isFuture || undefined}
      aria-label={dayLabel(cell)}
      aria-pressed={selected}
      aria-current={cell.isToday ? "date" : undefined}
      disabled={!stamped}
      tabIndex={selected ? 0 : -1}
      onClick={() => onSelect(cell.dateKey)}
      className={`relative flex aspect-[4/5] w-full items-start rounded-md border-2 p-[3px] text-left transition-colors enabled:cursor-pointer disabled:cursor-default sm:aspect-square sm:p-1.5 ${tone} ${focus}`}
    >
      <span
        aria-hidden
        className={`relative z-10 block font-sans text-plain-xs leading-none tabular-nums lg:text-plain-sm lg:leading-none ${cell.isToday ? "font-bold" : stamped ? "font-semibold" : ""}`}
      >
        {cell.day}
      </span>
      {cell.isToday && <span aria-hidden data-today-dot className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-accent sm:top-1.5 sm:right-1.5" />}
      {stamped && (
        <StampMark
          size={48}
          className={`absolute right-[4%] bottom-[3%] aspect-square h-auto w-[80%] sm:w-[64%] ${selected ? "-rotate-3" : "-rotate-12"}`}
        />
      )}
    </button>
  );
}

/** 하이드레이션 전·불러오는 중: 달력과 같은 칸 모양으로 자리만 잡는다(덜컹거림 방지) */
function CalendarPlaceholder({ summary = true }: { summary?: boolean }) {
  return (
    <div data-calendar-placeholder="true" aria-hidden className="flex flex-col gap-3">
      <div className="flex h-10 items-center justify-center">
        <span className="h-6 w-32 rounded-md bg-border/40" />
      </div>
      {summary && <span className="mx-auto h-5 w-44 rounded-md bg-border/25 lg:h-6" />}
      <div className="flex flex-col gap-0.5 sm:gap-1.5">
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
          {WEEKDAY_LABELS.map((label) => (
            <span key={label} className="pb-1 text-center text-xs text-muted/60 lg:text-sm">
              {label}
            </span>
          ))}
        </div>
        {Array.from({ length: PLACEHOLDER_ROWS }, (_, row) => (
          <div key={row} className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className="aspect-[4/5] rounded-md border-2 border-border/40 sm:aspect-square" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 고른 날 카드: 종이 쪽지에 옮겨 적은 문장처럼. 옛 문장이면 지어내지 않고 잔잔하게 알린다 */
function DetailCard({ detail }: { detail: TranscriptionDetail }) {
  return (
    <article aria-label={`${detail.dateLabel}에 필사한 문장`} className="sketch sketch-soft relative flex flex-col gap-3 px-5 pt-4 pb-5 lg:gap-4 lg:px-7 lg:pt-5 lg:pb-6">
      <div className="flex items-center justify-between gap-3">
        <time dateTime={detail.dateKey} className="font-hand text-lg text-muted lg:text-xl">
          {detail.dateLabel}
        </time>
        <StampMark size={40} className="h-9 w-9 shrink-0 rotate-6 lg:h-10 lg:w-10" />
      </div>
      {detail.quote ? (
        <figure className="flex flex-col gap-3 lg:gap-4">
          <blockquote className="border-l-2 border-accent pl-4 font-sans text-plain-base leading-loose break-keep text-fg lg:text-plain-lg lg:leading-loose">
            <p>{detail.quote.text}</p>
          </blockquote>
          <figcaption className="text-right font-hand text-xs text-muted break-keep sm:text-base lg:text-lg">{detail.byline}</figcaption>
        </figure>
      ) : (
        <p className="py-2 text-sm text-muted break-keep lg:text-base">이 날 필사한 문장은 지금 볼 수 없어요. 도장은 그대로 남아 있어요.</p>
      )}
    </article>
  );
}
