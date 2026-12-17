/**
 * 브라우저 저장소의 게스트 신원 (useSyncExternalStore 용).
 * 실제 연결은 localStorage, 데모 모드는 탭마다 다른 사람이 되도록 sessionStorage.
 */
import { isDemoMode } from "@/lib/supabase/config";
import { GUEST_STORAGE_KEY, parseGuest, withNickname, type Guest } from "./identity";

const listeners = new Set<() => void>();
let cached: { raw: string | null; guest: Guest | null } | null = null;

const storage = (): Storage | null => {
  try {
    return isDemoMode() ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
};

export const getGuest = (): Guest | null => {
  const raw = storage()?.getItem(GUEST_STORAGE_KEY) ?? null;
  if (!cached || cached.raw !== raw) cached = { raw, guest: parseGuest(raw) };
  return cached.guest;
};

/** 서버 렌더링 중엔 아직 모름 */
export const getServerGuest = (): Guest | null | undefined => undefined;

export const saveNickname = (nickname: string): Guest => {
  const guest = withNickname(getGuest(), nickname);
  try {
    storage()?.setItem(GUEST_STORAGE_KEY, JSON.stringify(guest));
  } catch {
    // 저장 불가(개인정보 보호 모드 등): 이번 페이지에서만 쓴다
    cached = { raw: JSON.stringify(guest), guest };
  }
  listeners.forEach((l) => l());
  return guest;
};

export const subscribeGuest = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
