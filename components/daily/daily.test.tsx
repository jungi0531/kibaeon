import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LobbyClient } from "@/components/lobby/lobby-client";
import { DailyClient } from "@/app/daily/daily-client";
import { metadata as dailyMetadata } from "@/app/daily/page";
import { getDailyQuote } from "@/lib/daily/date";
import type { DailyRecord } from "@/lib/daily/records";
import { ArchiveList } from "./archive-list";
import { DailyEntryCardView } from "./daily-entry-card";
import { RecordsTabs } from "./records-tabs";
import { SaveFailedNotice } from "./save-failed-notice";
import { AttendanceSummary, StampBoard } from "./stamp-board";
import { CompletionPanel, PencilToggle, ProgressLine, TranscriptionCard } from "./transcription-card";

const ROOT = join(__dirname, "..", "..");
const noop = () => {};
const DATE = "2026-12-19";
const quote = getDailyQuote(DATE);

const card = (overrides: Partial<Parameters<typeof TranscriptionCard>[0]> = {}) =>
  renderToStaticMarkup(
    <TranscriptionCard
      dateKey={DATE}
      quote={quote}
      pencilOn={false}
      onTogglePencil={noop}
      notice="guest"
      onComplete={noop}
      onRetry={noop}
      {...overrides}
    />,
  );

const rec = (dateKst: string, quoteId = getDailyQuote(dateKst).id): DailyRecord => ({ dateKst, quoteId, completedAt: "" });

describe("필사 카드", () => {
  const html = card();

  it("한국 날짜·문장·지은이·출전을 보여 준다", () => {
    expect(html).toContain("2026년 12월 19일 토요일");
    expect(html).toContain(`aria-label="${quote.text}"`);
    expect(html).toContain(quote.author);
    if (quote.source) expect(html).toContain(quote.source);
  });

  it("여러 줄 입력칸(종이 칸, 읽기 쉬운 글꼴)", () => {
    expect(html).toMatch(/<textarea[^>]*aria-label="필사 입력"/);
    expect(html).toMatch(/<textarea[^>]*class="[^"]*paper-field[^"]*font-sans[^"]*text-plain-lg/);
    expect(html).toMatch(/<textarea[^>]*lang="ko"/);
    expect(html).toMatch(/<textarea[^>]*spellcheck="false"/i);
  });

  it("글자 수와 얇은 진행 줄만 있고 타수·시간·승패는 없다", () => {
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="0"');
    expect(html).toContain(`0 / ${Array.from(quote.text).length}자`);
    expect(html).not.toMatch(/타수|타\/분|정확도|걸린 시간|승리|패배|이겼|졌어요/);
  });

  it("처음에는 도장이 없다", () => {
    expect(html).not.toContain("attendance-stamp.png");
  });
});

describe("연필 소리 토글", () => {
  it("꺼진 상태: aria-pressed=false, 소리 없는 키캡(.silentkey)", () => {
    const html = renderToStaticMarkup(<PencilToggle on={false} onToggle={noop} />);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toMatch(/class="[^"]*\bsilentkey\b/);
    expect(html).not.toMatch(/class="[^"]*\bkeycap\b/);
    expect(html).toContain("연필 소리");
    expect(html).toContain("focus-visible:outline");
  });
  it("켜진 상태: aria-pressed=true", () => {
    expect(renderToStaticMarkup(<PencilToggle on onToggle={noop} />)).toContain('aria-pressed="true"');
  });
  it("필사 카드 안에 있다", () => {
    expect(card()).toContain('aria-pressed="false"');
  });
});

describe("진행 줄", () => {
  it("퍼센트와 읽어 줄 글자 수", () => {
    const html = renderToStaticMarkup(<ProgressLine progress={{ typed: 30, total: 60, percent: 50 }} />);
    expect(html).toContain('aria-valuenow="50"');
    expect(html).toContain('aria-valuetext="60자 중 30자"');
    expect(html).toContain("width:50%");
  });
});

describe("필사를 마친 뒤", () => {
  it("출석 도장이 쾅 찍히는 애니메이션(.stamp-press)으로 나타난다", () => {
    const html = renderToStaticMarkup(<CompletionPanel notice="saved" onRetry={noop} />);
    expect(html).toMatch(/<img[^>]*alt="출석 도장"[^>]*class="[^"]*stamp-press/);
    expect(html).toContain("attendance-stamp.png");
  });
  it("게스트: 로그인하면 저장된다는 안내와 구글 로그인 버튼, 다시 써보기", () => {
    const html = renderToStaticMarkup(<CompletionPanel notice="guest" onRetry={noop} />);
    expect(html).toContain("로그인하면 출석 도장과 필사 기록이 저장돼요");
    expect(html).toContain("구글로 로그인");
    expect(html).toContain("다시 써보기");
  });
  it("로그인: 도장을 찍었다는 안내, 로그인 버튼 없음", () => {
    const html = renderToStaticMarkup(<CompletionPanel notice="saved" onRetry={noop} />);
    expect(html).toContain("출석 도장을 찍었어요");
    expect(html).not.toContain("구글로 로그인");
    expect(html).toContain("다시 써보기");
  });
  it("데모 모드: 저장되지 않는다는 안내", () => {
    expect(renderToStaticMarkup(<CompletionPanel notice="demo" onRetry={noop} />)).toContain("데모 모드");
  });
  it("로그인 상태를 모르면 안내 문장 없이 버튼만", () => {
    const html = renderToStaticMarkup(<CompletionPanel notice="pending" onRetry={noop} />);
    expect(html).not.toContain("로그인하면");
    expect(html).toContain("다시 써보기");
  });
});

describe("출석 도장 저장 실패 안내", () => {
  const html = renderToStaticMarkup(<SaveFailedNotice onRetry={noop} />);

  it("차분한 안내를 role=status 로 알린다", () => {
    expect(html).toContain('role="status"');
    expect(html).toContain("출석 도장을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
  });

  it("다시 저장 버튼을 준다", () => {
    expect(html).toMatch(/<button[^>]*>[^<]*다시 저장/);
  });

  it("저장 중이면 버튼을 막는다", () => {
    expect(renderToStaticMarkup(<SaveFailedNotice onRetry={noop} retrying />)).toMatch(/<button[^>]*disabled/);
  });

  it("필사 페이지가 저장 결과를 보고 실패 안내를 띄운다", () => {
    const client = readFileSync(join(ROOT, "app", "daily", "daily-client.tsx"), "utf8");
    expect(client).toContain("SaveFailedNotice");
    expect(client).toMatch(/\.ok/);
  });
});

describe("출석 도장판", () => {
  const stamped = new Set(["2026-12-17", "2026-12-18", "2026-12-19", "2026-11-30"]);
  const html = renderToStaticMarkup(<StampBoard stamped={stamped} todayKst={DATE} />);

  it("일~토 머리글과 이번 달 제목", () => {
    expect(html).toContain("2026년 12월");
    for (const d of ["일", "월", "화", "수", "목", "금", "토"]) expect(html).toContain(`>${d}</span>`);
    expect(html).toContain('role="grid"');
  });

  it("도장 찍은 이번 달 날마다 작은 도장 그림(앞 달 칸에는 그리지 않는다)", () => {
    expect(html.match(/attendance-stamp\.png/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html.match(/data-stamped="true"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="12월 18일 금요일, 출석 도장"');
  });

  it("오늘은 aria-current=date 로 표시", () => {
    expect(html).toContain('aria-label="12월 19일 토요일, 오늘, 출석 도장" aria-current="date"');
    expect(html.match(/aria-current="date"/g)).toHaveLength(1);
  });

  it("이전 달 버튼, 이번 달이면 다음 달 버튼은 막힘", () => {
    expect(html).toContain('aria-label="이전 달"');
    expect(html).toMatch(/aria-label="다음 달"[^>]*disabled=""/);
  });

  it("따뜻한 요약: 이번 달 · 누적 · 연속", () => {
    const summary = renderToStaticMarkup(<AttendanceSummary stamped={stamped} todayKst={DATE} />);
    const text = summary.replace(/<[^>]+>/g, "");
    expect(text).toContain("이번 달3일");
    expect(text).toContain("누적4일");
    expect(text).toContain("연속3일");
  });
});

describe("필사 보관함", () => {
  it("빈 상태는 따뜻한 안내", () => {
    expect(renderToStaticMarkup(<ArchiveList records={[]} />)).toContain("아직 보관한 필사가 없어요");
  });
  it("쓴 문장을 날짜·지은이와 함께 최신순으로", () => {
    const older = rec("2026-12-10");
    const newer = rec("2026-12-18");
    const html = renderToStaticMarkup(<ArchiveList records={[older, newer]} />);
    const q1 = getDailyQuote("2026-12-18");
    const q2 = getDailyQuote("2026-12-10");
    expect(html).toContain("2026년 12월 18일 금요일");
    expect(html.indexOf(q1.text)).toBeGreaterThan(-1);
    expect(html.indexOf(q1.text)).toBeLessThan(html.indexOf(q2.text));
    expect(html).toContain(q1.author);
  });
});

describe("기록 탭", () => {
  it("접근 가능한 탭: tablist · tab · aria-selected · tabpanel", () => {
    const html = renderToStaticMarkup(<RecordsTabs auth={{ status: "signedOut" }} records={null} todayKst={DATE} />);
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-selected="true"[^>]*>출석 도장판</);
    expect(html).toMatch(/aria-selected="false"[^>]*>필사 보관함</);
    expect(html).toContain('role="tabpanel"');
  });
  it("게스트에게는 로그인(선택) 안내", () => {
    const html = renderToStaticMarkup(<RecordsTabs auth={{ status: "signedOut" }} records={null} todayKst={DATE} />);
    expect(html).toContain("로그인하면 출석 도장과 필사 기록이 저장돼요");
  });
  it("보관함 탭을 열면 기록 목록", () => {
    const signedIn = { status: "signedIn", userId: "u", nickname: "a", preview: false, profileKnown: true } as const;
    const html = renderToStaticMarkup(<RecordsTabs auth={signedIn} records={[rec(DATE)]} todayKst={DATE} initialTab="archive" />);
    expect(html).toContain(quote.text);
    expect(html).not.toContain("구글로 로그인");
  });
});

describe("오늘의 필사 페이지", () => {
  it("메타데이터: 제목과 정규 주소", () => {
    expect(dailyMetadata.title).toBe("오늘의 필사");
    expect(dailyMetadata.alternates?.canonical).toBe("/daily");
  });
  it("서버 렌더에서는 날짜를 굳히지 않고 기다림 표시(정적 빌드에 날짜가 박히지 않게)", () => {
    const html = renderToStaticMarkup(<DailyClient />);
    expect(html).toContain("오늘의 필사");
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("<textarea");
  });
});

describe("로비의 오늘의 필사 입구", () => {
  it("로비에 /daily 링크가 있다", () => {
    expect(renderToStaticMarkup(<LobbyClient />)).toContain('href="/daily"');
  });
  it("오늘 문장 한 토막을 보여 준다", () => {
    const html = renderToStaticMarkup(<DailyEntryCardView dateKey={DATE} done={false} />);
    expect(html).toContain("오늘의 필사");
    expect(html).toContain(quote.text);
    expect(html).not.toContain("attendance-stamp.png");
    expect(html).not.toContain("오늘 완료");
  });
  it("오늘 마쳤으면 작은 도장과 오늘 완료", () => {
    const html = renderToStaticMarkup(<DailyEntryCardView dateKey={DATE} done />);
    expect(html).toContain("attendance-stamp.png");
    expect(html).toContain("오늘 완료");
  });
  it("날짜를 모를 때(서버 렌더)도 입구는 보인다", () => {
    const html = renderToStaticMarkup(<DailyEntryCardView dateKey={null} done={false} />);
    expect(html).toContain('href="/daily"');
  });
  it("방 만들기 카드는 그대로 남는다", () => {
    const html = renderToStaticMarkup(<LobbyClient />);
    expect(html).toContain("방 만들기");
    expect(html).toContain("방 참가");
  });
});

describe("디자인·문구 규칙", () => {
  const sources = [
    ...readdirSync(__dirname)
      .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.tsx"))
      .map((f) => join(__dirname, f)),
    join(ROOT, "app", "daily", "page.tsx"),
    join(ROOT, "app", "daily", "daily-client.tsx"),
  ].map((path) => ({ path, text: readFileSync(path, "utf8") }));

  it("금지 문구·이모지가 없다", () => {
    for (const { path, text } of sources) {
      expect(text, path).not.toMatch(/1\s*:\s*1|1대1|일대일|사수동/);
      expect(text, path).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it("흐림·그라데이션·흐린 그림자·임의 색을 쓰지 않는다", () => {
    for (const { path, text } of sources) {
      expect(text, path).not.toMatch(/backdrop-blur|bg-gradient|from-\w+-\d|shadow-(sm|md|lg|xl|2xl)|#[0-9a-fA-F]{3,6}\b/);
    }
  });

  it("필사 입력은 IME 조합 이벤트와 붙여넣기 막기를 쓴다", () => {
    const hook = readFileSync(join(__dirname, "use-transcription.ts"), "utf8");
    for (const word of ["onCompositionStart", "onCompositionEnd", "isComposing", "keyCode === 229", "onPaste", "onDrop", "onBeforeInput", "isPasteOrDropInputType", "canFinish", "evaluateChars"]) {
      expect(hook).toContain(word);
    }
  });

  it("다 쓰면 도장 소리를 낸다", () => {
    expect(readFileSync(join(__dirname, "transcription-card.tsx"), "utf8")).toMatch(/playStampSound\(\{ pencilOn \}\)/);
  });

  it("도장 애니메이션은 globals.css 에 있고 움직임 줄이기에서는 꺼진다", () => {
    const css = readFileSync(join(ROOT, "app", "globals.css"), "utf8");
    expect(css).toContain("@keyframes stamp-press");
    const block = css.slice(css.indexOf("prefers-reduced-motion: no-preference) {\n  .stamp-press"));
    expect(block).toContain("animation: stamp-press");
  });
});
