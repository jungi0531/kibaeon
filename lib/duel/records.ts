/**
 * 선택적 기록: rooms / match_results 테이블. 테이블이 없거나 실패해도 대결은 그대로 진행한다.
 */
import { getSupabaseClient } from "@/lib/supabase/client";

export const recordRoom = async (code: string): Promise<void> => {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  try {
    await supabase.from("rooms").insert({ code });
  } catch {
    // 무시
  }
};

export interface MatchResultRow {
  room_code: string;
  nickname: string;
  wpm: number;
  accuracy: number;
  time_ms: number;
  won: boolean;
}

export const recordMatchResult = async (row: MatchResultRow): Promise<void> => {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  try {
    await supabase.from("match_results").insert(row);
  } catch {
    // 무시
  }
};
