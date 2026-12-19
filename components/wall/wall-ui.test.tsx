import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LobbyClient } from "@/components/lobby/lobby-client";
import { BOSS_WALLS, NORMAL_WALLS } from "@/lib/wall/data";
import { EMPTY_BEST } from "@/lib/wall/storage";
import { BOSS_STAMP_SRC, WALL_HERO_SRC } from "./assets";
import { WallEntryCard } from "./wall-entry-card";
import { WallIntroView } from "./wall-intro";
import { WallPlay } from "./wall-play";
import { WallResultView, type WallRunSummary } from "./wall-result";

const noop = () => {};
const BANNED = /1\s*:\s*1|1대1|일대일/;
const EMOJI = /\p{Extended_Pictographic}/u;

const intro = (pack: "all" | "spelling" = "all", savedMissed = 0) =>
  renderToStaticMarkup(
    <WallIntroView pack={pack} onPack={noop} onStart={noop} best={EMPTY_BEST} savedMissed={savedMissed} onRetrySaved={noop} />,
  );

const summary = (over: Partial<WallRunSummary> = {}): WallRunSummary => ({
  mode: "normal",
  score: 1230,
  maxCombo: 7,
  cleared: 12,
  bossCleared: 1,
  missed: [NORMAL_WALLS[0], BOSS_WALLS[0]],
  ...over,
});

const result = (s: WallRunSummary) =>
  renderToStaticMarkup(
    <WallResultView summary={s} best={{ score: 1230, maxCombo: 7, clearedWalls: 12 }} isNewBest onAgain={noop} onRetryMissed={noop} onBack={noop} />,
  );

describe("인트로", () => {
  it("팩 버튼 4개·시작 버튼·히어로 그림", () => {
    const html = intro();
    for (const p of ["all", "spelling", "standard", "loanword"]) expect(html).toContain(`data-testid="wall-pack-${p}"`);
    expect(html).toContain('data-testid="wall-start"');
    expect(html).toContain(encodeURIComponent(WALL_HERO_SRC).replace(/%2F/g, "%2F"));
  });
  it("고른 팩만 눌린 상태", () => {
    const html = intro("spelling");
    expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="wall-pack-spelling"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*data-testid="wall-pack-all"/);
  });
  it("지난번 틀린 벽이 있으면 다시 도전 버튼", () => {
    expect(intro("all", 0)).not.toContain("wall-retry-saved");
    expect(intro("all", 4)).toContain("틀린 벽 4장만 다시 도전");
  });
});

describe("결과", () => {
  it("결과·복습 노트·틀린 벽 다시 도전", () => {
    const html = result(summary());
    expect(html).toContain('data-testid="wall-result"');
    expect(html).toContain('data-testid="wall-review-list"');
    expect(html.match(/data-testid="wall-review-item"/g)).toHaveLength(2);
    expect(html).toContain('data-testid="wall-retry-missed"');
    expect(html).toContain("분석되지 않아 소리 나는 대로");
    expect(html).toContain("새 최고 기록이에요!");
  });
  it("보스를 뚫었으면 도장", () => {
    expect(result(summary())).toContain(encodeURIComponent(BOSS_STAMP_SRC));
    expect(result(summary({ bossCleared: 0 }))).not.toContain(encodeURIComponent(BOSS_STAMP_SRC));
  });
  it("틀린 벽이 없으면 다시 도전 버튼도 목록도 없다", () => {
    const html = result(summary({ missed: [] }));
    expect(html).not.toContain("wall-retry-missed");
    expect(html).not.toContain("wall-review-list");
  });
});

describe("경기 화면(첫 렌더)", () => {
  const html = renderToStaticMarkup(
    <WallPlay pack="all" mode="normal" questions={[]} device="pc" character="mieum" fixedLayout={false} onFinish={noop} onQuit={noop} />,
  );
  it("무대·입력창·문 두 개(data-correct·data-text)", () => {
    expect(html).toContain('data-testid="wall-stage"');
    expect(html).toContain('data-testid="wall-input"');
    expect(html).toMatch(/data-testid="wall-door-0" data-correct="(true|false)" data-text="[가-힣]+"/);
    expect(html).toContain('data-testid="wall-door-1"');
    expect(html).not.toContain('data-testid="wall-door-2"');
    expect(html.match(/data-correct="true"/g)).toHaveLength(1);
  });
  it("입력창은 18px 글자, readOnly·disabled 없음", () => {
    const input = html.match(/<input[^>]*data-testid="wall-input"[^>]*>/)?.[0] ?? "";
    expect(input).toContain("text-[18px]");
    expect(input).not.toMatch(/readonly|disabled/i);
  });
  it("종이 조각 파티클은 고정 풀 10개", () => {
    expect(html.match(/pointer-events-none absolute opacity-0/g)).toHaveLength(10);
  });
  it("모바일 고정 레이아웃은 position: fixed + overscroll none", () => {
    const mobile = renderToStaticMarkup(
      <WallPlay pack="all" mode="normal" questions={[]} device="mobile" character="mieum" fixedLayout onFinish={noop} onQuit={noop} />,
    );
    expect(mobile).toMatch(/data-testid="wall-play"[^>]*class="fixed inset-0/);
    expect(mobile).toContain("overscroll-behavior:none");
  });
  it("다시 도전에서 보스였던 벽은 문이 세 개", () => {
    const boss = renderToStaticMarkup(
      <WallPlay pack="all" mode="retry" questions={[BOSS_WALLS[0]]} device="pc" character="mieum" fixedLayout={false} onFinish={noop} onQuit={noop} />,
    );
    expect(boss).toContain('data-testid="wall-door-2"');
    expect(boss).toContain("clamp(15px,4.2vw,20px)");
    expect(boss).toContain("break-keep");
  });
});

describe("로비 진입", () => {
  it("벽 뚫기 카드가 /wall 로 이어진다", () => {
    const html = renderToStaticMarkup(<WallEntryCard />);
    expect(html).toMatch(/href="\/wall"[^>]*data-testid="lobby-wall"|data-testid="lobby-wall"[^>]*href="\/wall"/);
  });
  it("로비에 벽 뚫기 카드가 있다", () => {
    expect(renderToStaticMarkup(<LobbyClient />)).toContain('data-testid="lobby-wall"');
  });
});

describe("금지 사항", () => {
  const dir = join(process.cwd(), "components/wall");
  const sources = readdirSync(dir)
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.tsx"))
    // 주석(설명)은 빼고 코드만 본다
    .map((f) => [f, readFileSync(join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")] as const);
  const markup = [intro(), result(summary()), renderToStaticMarkup(<WallEntryCard />)].join("");

  it("문구에 금지어·이모지가 없다", () => {
    expect(markup).not.toMatch(BANNED);
    expect(markup).not.toMatch(EMOJI);
  });
  it("backdrop-blur·그라데이션·글로우를 쓰지 않는다", () => {
    for (const [f, src] of sources) {
      expect(src, f).not.toMatch(/backdrop-blur|gradient|drop-shadow|blur-|glow/);
    }
  });
  it("벽 전환에 blur()·readOnly·disabled 를 쓰지 않는다(iOS 키보드 유지)", () => {
    for (const [f, src] of sources.filter(([name]) => name === "use-wall-input.ts" || name === "wall-play.tsx")) {
      expect(src, f).not.toMatch(/\.blur\(|readOnly|disabled/);
    }
  });
});
