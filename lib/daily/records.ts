/**
 * 오늘의 필사 출석 기록(public.daily_transcriptions). 내 행만 읽고 쓴다(RLS).
 * 저장·조회 실패는 조용히 넘어간다: 데모 모드·네트워크 오류·테이블 없음이어도 필사 흐름을 막지 않는다.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase/client";
import { parseDateKey } from "./date";

export const DAILY_TABLE = "daily_transcriptions";
const MAX_QUOTE_ID = 64;
/** 몇 년치를 넉넉히 */
const FETCH_LIMIT = 2000;

export interface DailyRecord {
  /** 한국 날짜 "YYYY-MM-DD" */
  dateKst: string;
  quoteId: string;
  /** ISO 시각. 모르면 빈 문자열 */
  completedAt: string;
}

/** 이 모듈이 쓰는 클라이언트 부분(테스트에서 가짜로 바꿔 끼운다) */
export type DailyRecordsClient = Pick<SupabaseClient, "from">;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const isQuoteId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_QUOTE_ID;

/** 외부 행 검증. 깨졌으면 null */
export const parseDailyRecord = (row: unknown): DailyRecord | null => {
  if (!isRecord(row)) return null;
  const { date_kst: dateKst, quote_id: quoteId, completed_at: completedAt } = row;
  if (typeof dateKst !== "string" || !parseDateKey(dateKst) || !isQuoteId(quoteId)) return null;
  return { dateKst, quoteId, completedAt: typeof completedAt === "string" ? completedAt : "" };
};

const byDateDesc = (a: DailyRecord, b: DailyRecord): number => (a.dateKst < b.dateKst ? 1 : a.dateKst > b.dateKst ? -1 : 0);

/** 낙관적 반영: 같은 날 기록이 없을 때만 넣고 최신순으로. 이미 있으면 같은 배열 그대로 */
export const withDailyRecord = (records: readonly DailyRecord[], record: DailyRecord): readonly DailyRecord[] =>
  records.some((r) => r.dateKst === record.dateKst) ? records : [...records, record].sort(byDateDesc);

export const stampedDateSet = (records: readonly DailyRecord[]): Set<string> => new Set(records.map((r) => r.dateKst));

export type DailyRecordsLoad = { ok: true; records: DailyRecord[] } | { ok: false };

/**
 * 내 출석 기록(최신순)을 성공·실패로 구분해 읽는다(던지지 않는다).
 * 화면이 "다시 시도"를 보여 줘야 할 때 쓴다. 클라이언트·userId 가 없으면 부르지 않고 실패.
 */
export const loadDailyRecords = async (
  userId: string,
  client: DailyRecordsClient | null = getSupabaseClient(),
): Promise<DailyRecordsLoad> => {
  if (!client || !userId) return { ok: false };
  try {
    const { data, error } = await client
      .from(DAILY_TABLE)
      .select("date_kst, quote_id, completed_at")
      .eq("user_id", userId)
      .order("date_kst", { ascending: false })
      .limit(FETCH_LIMIT);
    if (error || !Array.isArray(data)) return { ok: false };
    return { ok: true, records: data.map(parseDailyRecord).filter((r): r is DailyRecord => r !== null) };
  } catch {
    return { ok: false };
  }
};

/** 내 출석 기록(최신순). 어떤 실패에도 빈 배열 */
export const fetchDailyRecords = async (
  userId: string,
  client: DailyRecordsClient | null = getSupabaseClient(),
): Promise<DailyRecord[]> => {
  const result = await loadDailyRecords(userId, client);
  return result.ok ? result.records : [];
};

/**
 * 오늘 출석 저장. (user_id, date_kst) 가 이미 있으면 아무것도 바꾸지 않는다(ON CONFLICT DO NOTHING).
 * completed_at 은 DB 기본값(now())을 쓴다: RLS 가 서버 시각 ±5분만 받기 때문이다.
 */
export const saveDailyRecord = async (
  userId: string,
  dateKst: string,
  quoteId: string,
  client: DailyRecordsClient | null = getSupabaseClient(),
): Promise<{ ok: boolean }> => {
  if (!client || !userId || !parseDateKey(dateKst) || !isQuoteId(quoteId)) return { ok: false };
  try {
    const { error } = await client
      .from(DAILY_TABLE)
      .upsert({ user_id: userId, date_kst: dateKst, quote_id: quoteId }, { onConflict: "user_id,date_kst", ignoreDuplicates: true });
    return { ok: !error };
  } catch {
    return { ok: false };
  }
};
