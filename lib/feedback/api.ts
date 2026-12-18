/** 피드백 보내기 (Supabase) 와 보낸 시각 기록(localStorage). 순수 판정은 ./feedback */
import { getSupabaseClient } from "@/lib/supabase/client";
import { FEEDBACK_SENT_AT_KEY, parseSentAt, type FeedbackRow } from "./feedback";

export type SendResult = "sent" | "failed" | "unavailable";

/** insert 만 한다. select 권한이 없으므로 .select() 를 붙이지 않는다 */
export const sendFeedback = async (row: FeedbackRow): Promise<SendResult> => {
  const supabase = getSupabaseClient();
  if (!supabase) return "unavailable";
  try {
    const { error } = await supabase.from("feedback").insert(row);
    return error ? "failed" : "sent";
  } catch {
    return "failed";
  }
};

export const readSentAt = (): number | null => {
  try {
    return parseSentAt(window.localStorage.getItem(FEEDBACK_SENT_AT_KEY));
  } catch {
    return null;
  }
};

export const writeSentAt = (at: number): void => {
  try {
    window.localStorage.setItem(FEEDBACK_SENT_AT_KEY, String(at));
  } catch {
    // 저장소를 못 쓰면 쿨다운 없이 DB 제약만 남는다
  }
};
