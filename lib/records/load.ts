/** 내 기록 불러오기: 미리보기면 가짜 기록, 아니면 Supabase */
import { previewRecords } from "@/lib/auth/preview";
import type { AuthState } from "@/lib/auth/state";
import { fetchMyRecords } from "./api";
import type { RecordEntry } from "./stats";

export const loadMyRecords = async (auth: Extract<AuthState, { status: "signedIn" }>): Promise<RecordEntry[]> =>
  auth.preview ? previewRecords(Date.now()) : fetchMyRecords(auth.userId);
