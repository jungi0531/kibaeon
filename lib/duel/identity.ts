/** 게스트 신원: 회원가입 없이 uuid + 닉네임. */
export interface Guest {
  playerId: string;
  nickname: string;
}

export const GUEST_STORAGE_KEY = "kibaeon:guest";
export const NICKNAME_MAX = 12;

/** 앞뒤 공백 제거, 연속 공백 하나로, 최대 12자 */
export const normalizeNickname = (input: string): string =>
  Array.from(input.trim().replace(/\s+/g, " ")).slice(0, NICKNAME_MAX).join("").trim();

export const isValidNickname = (nickname: string): boolean =>
  nickname.length > 0 && nickname === normalizeNickname(nickname);

export const parseGuest = (raw: string | null): Guest | null => {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const { playerId, nickname } = data as Record<string, unknown>;
    if (typeof playerId !== "string" || playerId.length < 8 || typeof nickname !== "string") return null;
    const normalized = normalizeNickname(nickname);
    return normalized ? { playerId, nickname: normalized } : null;
  } catch {
    return null;
  }
};

/** crypto.randomUUID 는 보안 컨텍스트(https·localhost)에서만 있으므로 대체 구현을 둔다. */
export const createPlayerId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes =
    typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function"
      ? crypto.getRandomValues(new Uint8Array(16))
      : Uint8Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** 닉네임 저장. 기존 playerId 는 유지한다. */
export const withNickname = (current: Guest | null, nickname: string, makeId = createPlayerId): Guest => ({
  playerId: current?.playerId ?? makeId(),
  nickname: normalizeNickname(nickname),
});

/** 로그인했으면 게스트 playerId(실시간 신원)는 유지하고 닉네임만 프로필 것으로 바꾼다 */
export const effectiveGuest = (guest: Guest | null, profile: { nickname: string } | null): Guest | null => {
  if (!guest || !profile) return guest;
  return { playerId: guest.playerId, nickname: profile.nickname };
};
