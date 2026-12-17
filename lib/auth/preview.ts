/**
 * 스크린샷·디자인 확인용 미리보기: 가짜 로그인 상태와 가짜 기록.
 * 개발 환경(NODE_ENV !== "production")에서 ?preview=1 일 때만 켜진다.
 */
import type { RecordEntry } from "@/lib/records/stats";

export const isPreviewEnabled = (nodeEnv: string | undefined, search: string): boolean =>
  !!nodeEnv && nodeEnv !== "production" && new URLSearchParams(search).get("preview") === "1";

export const PREVIEW_PROFILE = { id: "00000000-0000-4000-8000-000000000000", nickname: "미리보기", email: "preview@example.com" };

type Seed = Pick<RecordEntry, "mode" | "outcome" | "byForfeit" | "finished"> & { wpm: number | null; accuracy: number | null };

const SEEDS: Seed[] = [
  { mode: "duel", outcome: "win", byForfeit: false, finished: true, wpm: 412, accuracy: 97 },
  { mode: "practice", outcome: null, byForfeit: false, finished: true, wpm: 386, accuracy: 95 },
  { mode: "duel", outcome: "lose", byForfeit: false, finished: true, wpm: 351, accuracy: 93 },
  { mode: "duel", outcome: "draw", byForfeit: false, finished: true, wpm: 370, accuracy: 96 },
  { mode: "practice", outcome: null, byForfeit: false, finished: true, wpm: 398, accuracy: 98 },
  { mode: "duel", outcome: "win", byForfeit: true, finished: false, wpm: null, accuracy: null },
  { mode: "duel", outcome: "lose", byForfeit: false, finished: false, wpm: null, accuracy: null },
];

/** 최신순 가짜 기록 24개. 기준 시각에서 3시간 간격으로 거슬러 올라간다 */
export const previewRecords = (now: number): RecordEntry[] =>
  Array.from({ length: 24 }, (_, i) => {
    const seed = SEEDS[i % SEEDS.length];
    const drift = (i * 7) % 23;
    return {
      id: `preview-${i}`,
      createdAt: new Date(now - i * 3 * 3600_000).toISOString(),
      mode: seed.mode,
      outcome: seed.outcome,
      byForfeit: seed.byForfeit,
      finished: seed.finished,
      wpm: seed.wpm === null ? null : seed.wpm - drift,
      accuracy: seed.accuracy,
      timeMs: seed.finished ? 9000 + drift * 300 : null,
    };
  });

/** 미리보기 중엔 내부 링크에 ?preview=1 을 유지한다 */
export const withPreview = (href: string, preview: boolean): string => {
  if (!preview || /[?&]preview=1(&|$)/.test(href)) return href;
  return `${href}${href.includes("?") ? "&" : "?"}preview=1`;
};
