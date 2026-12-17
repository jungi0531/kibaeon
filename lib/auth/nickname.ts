import { normalizeNickname } from "@/lib/duel/identity";

export const DEFAULT_NICKNAME = "플레이어";

const stringField = (meta: unknown, key: string): string =>
  typeof meta === "object" && meta !== null && typeof (meta as Record<string, unknown>)[key] === "string"
    ? ((meta as Record<string, unknown>)[key] as string)
    : "";

const emailLocalPart = (email: string | null): string => (email ? email.split("@")[0] : "");

/**
 * 구글 계정 정보로 기본 닉네임을 만든다: full_name → name → 이메일 앞부분 → "플레이어".
 * 닉네임 규칙(공백 정리, 1~12자)에 맞게 다듬는다.
 */
export const defaultNickname = (userMetadata: unknown, email: string | null): string => {
  const candidates = [stringField(userMetadata, "full_name"), stringField(userMetadata, "name"), emailLocalPart(email)];
  for (const candidate of candidates) {
    const nickname = normalizeNickname(candidate);
    if (nickname) return nickname;
  }
  return DEFAULT_NICKNAME;
};
