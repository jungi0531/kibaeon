import { isPlausibleResult } from "./plausible";
/** 내 기록 페이지: DB 행 검증, 집계, 표시 문구 */
import type { RecordMode, RecordOutcome } from "./rows";

export interface RecordEntry {
  id: string;
  createdAt: string;
  mode: RecordMode;
  wpm: number | null;
  accuracy: number | null;
  timeMs: number | null;
  finished: boolean;
  outcome: RecordOutcome | null;
  byForfeit: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const numOrNull = (v: unknown): number | null | undefined =>
  v === null || v === undefined ? null : typeof v === "number" && Number.isFinite(v) ? v : undefined;

/** DB 행 → 기록. 예전 게스트 행처럼 새 컬럼이 비어 있으면 기본값(대결·완주·부전승 아님) */
export const parseRecordEntry = (row: unknown): RecordEntry | null => {
  if (!isObj(row) || typeof row.id !== "string" || typeof row.created_at !== "string") return null;
  const mode = row.mode ?? "duel";
  if (mode !== "practice" && mode !== "duel") return null;
  const outcome = row.outcome ?? null;
  if (outcome !== null && outcome !== "win" && outcome !== "lose" && outcome !== "draw") return null;
  const wpm = numOrNull(row.wpm);
  const accuracy = numOrNull(row.accuracy);
  const timeMs = numOrNull(row.time_ms);
  if (wpm === undefined || accuracy === undefined || timeMs === undefined) return null;
  return {
    id: row.id,
    createdAt: row.created_at,
    mode,
    wpm,
    accuracy,
    timeMs,
    finished: typeof row.finished === "boolean" ? row.finished : true,
    outcome,
    byForfeit: row.by_forfeit === true,
  };
};

export interface RecordSummary {
  total: number;
  practiceCount: number;
  duelCount: number;
  /** 완주한 기록 중 최고 타수 */
  bestWpm: number | null;
  /** 완주한 기록의 평균 정확도(반올림) */
  averageAccuracy: number | null;
  wins: number;
  losses: number;
  draws: number;
  /** 승리 중 부전승 수 */
  forfeitWins: number;
}

const count = (records: readonly RecordEntry[], pred: (r: RecordEntry) => boolean) => records.filter(pred).length;

export const summarize = (records: readonly RecordEntry[]): RecordSummary => {
  const finished = records.filter((r) => r.finished && r.wpm !== null && r.accuracy !== null && isPlausibleResult(r.wpm, r.timeMs));
  const duels = records.filter((r) => r.mode === "duel");
  return {
    total: records.filter((r) => isPlausibleResult(r.wpm, r.timeMs)).length,
    practiceCount: count(records, (r) => r.mode === "practice" && isPlausibleResult(r.wpm, r.timeMs)),
    duelCount: duels.length,
    bestWpm: finished.length ? Math.max(...finished.map((r) => r.wpm ?? 0)) : null,
    averageAccuracy: finished.length
      ? Math.round(finished.reduce((sum, r) => sum + (r.accuracy ?? 0), 0) / finished.length)
      : null,
    wins: count(duels, (r) => r.outcome === "win"),
    losses: count(duels, (r) => r.outcome === "lose"),
    draws: count(duels, (r) => r.outcome === "draw"),
    forfeitWins: count(duels, (r) => r.outcome === "win" && r.byForfeit),
  };
};

export const modeLabel = (mode: RecordMode): string => (mode === "practice" ? "연습" : "대결");

export const resultLabel = (r: RecordEntry): string => {
  if (r.mode === "practice" || r.outcome === null) return "—";
  if (r.outcome === "draw") return "무승부";
  if (r.outcome === "win") return r.byForfeit ? "부전승" : "승리";
  return r.finished ? "패배" : "패배(미완주)";
};

const dateParts = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "12월 17일 14:05" (한국 시간) */
export const formatRecordDate = (iso: string): string => {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "—";
  const parts = Object.fromEntries(dateParts.formatToParts(new Date(time)).map((p) => [p.type, p.value]));
  return `${parts.month}월 ${parts.day}일 ${parts.hour}:${parts.minute}`;
};
