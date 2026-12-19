import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getDailyQuote } from "@/lib/daily/date";
import { previewDailyRecords } from "@/lib/daily/preview";
import type { DailyRecord } from "@/lib/daily/records";
import { TranscriptionCalendarView, type CalendarData } from "./transcription-calendar";

const noop = () => {};
const TODAY = "2026-12-19";
const rec = (dateKst: string, quoteId = getDailyQuote(dateKst).id): DailyRecord => ({ dateKst, quoteId, completedAt: "" });
const render = (data: CalendarData, opts: { todayKst?: string | null; preview?: boolean } = {}) =>
  renderToStaticMarkup(
    <TranscriptionCalendarView data={data} todayKst={opts.todayKst === undefined ? TODAY : opts.todayKst} preview={opts.preview ?? false} onRetry={noop} />,
  );
const ready = (records: DailyRecord[]): CalendarData => ({ kind: "ready", records });

const attr = (el: string, name: string) => el.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const dayButtons = (html: string) => html.match(/<button[^>]*data-date="[^"]+"[^>]*>[\s\S]*?<\/button>/g) ?? [];
const dayButton = (html: string, dateKey: string) => dayButtons(html).find((b) => attr(b, "data-date") === dateKey) ?? "";

describe("필사 달력: 기록 있음", () => {
  const records = [rec("2026-12-18", "laozi-64"), rec("2026-12-10"), rec("2026-12-03"), rec("2026-11-30")];
  const html = render(ready(records));

  it("'필사 달력' 섹션(h2) + 'YYYY년 M월' 손글씨 머리글(aria-live) + 이전/다음 달 버튼", () => {
    expect(html).toMatch(/<h2[^>]*id="myroom-calendar"[^>]*>필사 달력<\/h2>/);
    expect(html).toMatch(/<h3[^>]*aria-live="polite"[^>]*>2026년 12월<\/h3>/);
    expect(html).toMatch(/<h3[^>]*class="[^"]*font-hand/);
    expect(html).toMatch(/<button[^>]*aria-label="이전 달"/);
    // 오늘이 속한 달이라 다음 달은 못 간다
    expect(html).toMatch(/<button[^>]*aria-label="다음 달"[^>]*disabled=""/);
  });

  it("보고 있는 달 필사 일수 · 누적 · 연속 요약", () => {
    const summary = html.match(/<dl[^>]*aria-label="필사 요약"[^>]*>[\s\S]*?<\/dl>/)?.[0] ?? "";
    const pairs = [...summary.matchAll(/<dt[^>]*>([^<]*)<\/dt><dd[^>]*>([^<]*)<\/dd>/g)].map((m) => `${m[1]} ${m[2]}`);
    expect(pairs).toEqual(["12월 3일", "누적 4일", "연속 1일"]);
  });

  it("일~토 7열 grid, 머리글은 columnheader", () => {
    expect(html).toMatch(/role="grid"[^>]*aria-labelledby="myroom-calendar-month"/);
    const headers = html.match(/role="columnheader"[^>]*>[^<]*</g)?.map((h) => h.replace(/.*>/, "").replace("<", ""));
    expect(headers).toEqual(["일", "월", "화", "수", "목", "금", "토"]);
    expect(html.match(/role="row"/g)).toHaveLength(1 + 5);
  });

  it("그 달 날짜마다 버튼 하나(앞뒤 달 칸은 버튼이 아니다)", () => {
    expect(dayButtons(html)).toHaveLength(31);
    expect(dayButton(html, "2026-11-30")).toBe("");
  });

  it("도장 찍은 날: 누를 수 있고 주홍 도장 그림, 이름에 '필사함'", () => {
    const b = dayButton(html, "2026-12-10");
    expect(b).not.toMatch(/disabled=""/);
    expect(b).toContain("attendance-stamp.png");
    expect(attr(b, "aria-label")).toBe("12월 10일 목요일, 필사함");
    // 숫자는 왼쪽 위 작은 글씨로 도장 위에 남는다
    expect(b).toMatch(/<span[^>]*aria-hidden="true"[^>]*>10<\/span>/);
    // 도장은 칸을 다 덮지 않고 오른쪽 아래에(옛 도장판의 94% 와 다르게)
    expect(b).not.toContain("94%");
    // 모바일: 칸을 세로로 조금 길게(4:5) 해 숫자 줄 아래에 도장을 크게(칸 너비의 80%), sm 이상은 정사각 칸에 64%
    expect(attr(b, "class")).toMatch(/(^|\s)aspect-\[4\/5\](\s|$)/);
    expect(attr(b, "class")).toMatch(/(^|\s)sm:aspect-square(\s|$)/);
    // 버튼 기본 세로 가운데 정렬을 끄고 숫자를 칸 맨 위에 붙인다(가운데로 내려오면 도장과 겹친다)
    expect(attr(b, "class")).toMatch(/(^|\s)flex(\s|$)/);
    expect(attr(b, "class")).toMatch(/(^|\s)items-start(\s|$)/);
    const img = b.match(/<img[^>]*>/)?.[0] ?? "";
    const imgClass = attr(img, "class") ?? "";
    for (const c of ["right-[4%]", "bottom-[3%]", "aspect-square", "h-auto", "w-[80%]", "sm:w-[64%]"]) expect(imgClass.split(/\s+/)).toContain(c);
  });

  it("도장 없는 날·미래 날은 disabled(빈 클릭 없음), 미래는 흐리게", () => {
    const empty = dayButton(html, "2026-12-11");
    expect(empty).toMatch(/disabled=""/);
    expect(empty).not.toContain("attendance-stamp.png");
    const future = dayButton(html, "2026-12-25");
    expect(future).toMatch(/disabled=""/);
    expect(future).toMatch(/data-future="true"/);
  });

  it("기본 선택은 그 달 가장 최근 완료일(aria-pressed), 나머지는 false", () => {
    expect(attr(dayButton(html, "2026-12-18"), "aria-pressed")).toBe("true");
    expect(attr(dayButton(html, "2026-12-10"), "aria-pressed")).toBe("false");
    expect(dayButtons(html).filter((b) => attr(b, "aria-pressed") === "true")).toHaveLength(1);
  });

  it("roving tabindex: 선택된 날만 tab 으로 들어온다", () => {
    expect(attr(dayButton(html, "2026-12-18"), "tabindex")).toBe("0");
    expect(attr(dayButton(html, "2026-12-10"), "tabindex")).toBe("-1");
  });

  it("오늘은 aria-current=date(도장이 없어도)", () => {
    const today = dayButton(html, TODAY);
    expect(attr(today, "aria-current")).toBe("date");
    expect(attr(today, "aria-label")).toBe("12월 19일 토요일, 오늘");
    expect(dayButtons(html).filter((b) => b.includes('aria-current="date"'))).toHaveLength(1);
    // 숫자를 가리지 않는 작은 점으로 표시
    expect(today).toContain("data-today-dot");
    expect(dayButton(html, "2026-12-18")).not.toContain("data-today-dot");
  });

  it("버튼은 포커스 표시가 있다", () => {
    for (const b of dayButtons(html)) expect(b).toContain("focus-visible:outline");
  });

  it("고른 날 카드: 날짜(time)·필사 본문(인용)·지은이 · 출전", () => {
    expect(html).toMatch(/<time[^>]*dateTime="2026-12-18"[^>]*>2026년 12월 18일 금요일<\/time>/i);
    expect(html).toMatch(/<blockquote[^>]*class="[^"]*break-keep/);
    expect(html).toContain("아름드리 나무도 털끝만 한 싹에서 자라고");
    expect(html).toContain("노자 · 도덕경 64장");
  });

  it("출처 줄: 좁은 화면에서도 오른쪽 정렬 + 단어 중간에서 끊기지 않는다", () => {
    const caption = html.match(/<figcaption[^>]*>/)?.[0] ?? "";
    const classes = (attr(caption, "class") ?? "").split(/\s+/);
    for (const c of ["text-right", "break-keep", "text-xs", "sm:text-base", "lg:text-lg"]) expect(classes).toContain(c);
  });

  it("섹션 제목(h2)은 단어 중간에서 끊기지 않는다", () => {
    expect(attr(html.match(/<h2[^>]*>/)?.[0] ?? "", "class")?.split(/\s+/)).toContain("break-keep");
  });

  it("오늘 아직 안 썼으면 오늘의 필사 하러 가기 링크", () => {
    expect(html).toMatch(/<a[^>]*href="\/daily"[^>]*>[\s\S]*?오늘의 필사 하러 가기/);
  });
});

describe("필사 달력: 여러 상황", () => {
  it("오늘 이미 찍었으면 조용히 '오늘의 필사 보기'", () => {
    const html = render(ready([rec(TODAY)]));
    expect(html).toContain("오늘의 필사 보기");
    expect(html).not.toContain("하러 가기");
    expect(attr(dayButton(html, TODAY), "aria-label")).toBe("12월 19일 토요일, 오늘, 필사함");
  });

  it("이어 쓰는 중이 아니면 연속은 빼고 보여 준다(벌주는 0일 없음)", () => {
    const html = render(ready([rec("2026-12-10")]));
    const summary = html.match(/<dl[^>]*aria-label="필사 요약"[^>]*>[\s\S]*?<\/dl>/)?.[0] ?? "";
    expect(summary).toContain("누적");
    expect(summary).not.toContain("연속");
  });

  it("이 달 기록이 없으면 잔잔한 빈 상태 + 하러 가기, 카드 없음", () => {
    const html = render(ready([rec("2026-11-02")]));
    expect(html).toContain("이 달에는 아직 찍은 도장이 없어요");
    expect(html).toContain("오늘의 필사 하러 가기");
    expect(html).not.toContain("<blockquote");
    expect(dayButtons(html).every((b) => /disabled=""/.test(b))).toBe(true);
  });

  it("옛 quote_id: 도장은 찍히고 카드에는 볼 수 없다는 문구(지어내지 않는다)", () => {
    const html = render(ready([rec("2026-12-18", "retired-quote-01")]));
    expect(dayButton(html, "2026-12-18")).toContain("attendance-stamp.png");
    expect(html).toContain("이 날 필사한 문장은 지금 볼 수 없어요");
    expect(html).not.toContain(getDailyQuote("2026-12-18").text.slice(0, 12));
  });

  it("preview: 샘플 도장이 찍히고 링크에 ?preview=1 유지", () => {
    const html = render(ready(previewDailyRecords(TODAY)), { preview: true });
    expect(dayButtons(html).filter((b) => b.includes("attendance-stamp.png")).length).toBe(6);
    expect(html).toContain('href="/daily?preview=1"');
    expect(html).not.toContain('href="/daily"');
  });

  it("게스트: 빈 달력 + 로그인하면 도장이 찍힌다는 안내 + 하러 가기, 로그인 버튼은 두지 않는다", () => {
    const html = render({ kind: "guest" });
    expect(html).toContain("로그인하면 필사한 날마다 도장이 찍히고");
    expect(html).toContain("오늘의 필사 하러 가기");
    expect(html).not.toContain("구글로 로그인");
    expect(html).not.toContain("attendance-stamp.png");
    expect(html).toContain('role="grid"');
  });

  it("데모 모드: 기록이 저장되지 않는다는 안내 + 하러 가기", () => {
    const html = render({ kind: "demo" });
    expect(html).toContain("데모 모드에서는 필사 기록이 저장되지 않아요");
    expect(html).toContain('href="/daily"');
  });

  it("불러오는 중: role=status 문구, 달력 자리를 비워 두지 않는다(덜컹거림 방지)", () => {
    const html = render({ kind: "loading" });
    expect(html).toMatch(/role="status"[^>]*>[\s\S]*?필사 기록을 불러오는 중/);
    expect(html).toContain('data-calendar-placeholder="true"');
    expect(dayButtons(html)).toHaveLength(0);
  });

  it("오늘(KST)을 아직 모르면(하이드레이션 전) 기록이 있어도 자리만 잡아 둔다", () => {
    const html = render(ready([rec("2026-12-18")]), { todayKst: null });
    expect(html).toContain('data-calendar-placeholder="true"');
    expect(dayButtons(html)).toHaveLength(0);
  });

  it("실패: 잔잔한 문구 + 다시 시도 버튼", () => {
    const html = render({ kind: "error" });
    expect(html).toContain("필사 기록을 불러오지 못했어요");
    expect(html).toMatch(/<button[^>]*>[\s\S]*?다시 시도/);
  });

  it("어느 상황이든 id 가 겹치지 않고, 이모지·금지 문구·금지 효과가 없다", () => {
    const views = [
      render(ready([rec("2026-12-18")])),
      render(ready([])),
      render({ kind: "guest" }),
      render({ kind: "demo" }),
      render({ kind: "loading" }),
      render({ kind: "error" }),
    ];
    for (const view of views) {
      const ids = [...view.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size).toBe(ids.length);
      expect(view).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(view).not.toMatch(/1:1|1대1|일대일/);
      expect(view).not.toMatch(/backdrop-blur|gradient|shadow-glow|drop-shadow/);
    }
  });
});
