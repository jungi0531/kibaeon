/** 기록 저장·조회 (Supabase). 실패해도 게임 흐름을 막지 않는다 */
import { getSupabaseClient } from "@/lib/supabase/client";
import type { RecordInsert } from "./rows";
import { parseRecordEntry, type RecordEntry } from "./stats";

export const saveRecord = async (row: RecordInsert | null): Promise<void> => {
  const supabase = getSupabaseClient();
  if (!row || !supabase) return;
  try {
    await supabase.from("match_results").insert(row);
  } catch {
    // 무시
  }
};

const COLUMNS = "id, created_at, mode, wpm, accuracy, time_ms, finished, outcome, by_forfeit";

/** 내 기록(최신순). 집계용으로 넉넉히 가져온다 */
export const fetchMyRecords = async (userId: string, limit = 500): Promise<RecordEntry[]> => {
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("match_results")
    .select(COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) throw new Error("기록을 불러오지 못했어요");
  return data.map(parseRecordEntry).filter((r): r is RecordEntry => r !== null);
};
