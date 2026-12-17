/** 로그인 상태 타입과 선택자 (순수) */
import { isValidNickname } from "@/lib/duel/identity";

export type AuthState =
  | { status: "disabled" } // 데모 모드: 로그인 기능 없음
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; userId: string; email: string | null; nickname: string; preview: boolean };

export const initialAuthState = (demoMode: boolean): AuthState =>
  demoMode ? { status: "disabled" } : { status: "loading" };

export const signedInProfile = (auth: AuthState): { nickname: string } | null =>
  auth.status === "signedIn" ? { nickname: auth.nickname } : null;

/** 실제 로그인일 때만 기록을 저장한다 */
export const canSaveRecords = (auth: AuthState): auth is Extract<AuthState, { status: "signedIn" }> =>
  auth.status === "signedIn" && !auth.preview;

/** profiles 행에서 닉네임. 없거나 규칙을 어기면 null */
export const parseProfileNickname = (row: unknown): string | null => {
  if (typeof row !== "object" || row === null) return null;
  const nickname: unknown = (row as Record<string, unknown>).nickname;
  return typeof nickname === "string" && isValidNickname(nickname) ? nickname : null;
};
