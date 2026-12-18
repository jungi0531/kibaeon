/** 고른 키캡 캐릭터 저장소(localStorage, useSyncExternalStore 용). 해석은 characters.ts 의 순수 함수 */
import { CHARACTER_STORAGE_KEY, DEFAULT_CHARACTER, parseCharacterId, type CharacterId } from "./characters";

const listeners = new Set<() => void>();
let memory: CharacterId | null = null; // 저장 불가일 때 이번 페이지에서만

const read = (): string | null => {
  try {
    return window.localStorage.getItem(CHARACTER_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const getCharacter = (): CharacterId => memory ?? parseCharacterId(read());

/** 서버 렌더링 중에는 기본 캐릭터 */
export const getServerCharacter = (): CharacterId => DEFAULT_CHARACTER;

export const setCharacter = (id: CharacterId): void => {
  try {
    window.localStorage.setItem(CHARACTER_STORAGE_KEY, id);
    memory = null;
  } catch {
    memory = id;
  }
  listeners.forEach((l) => l());
};

export const subscribeCharacter = (listener: () => void): (() => void) => {
  listeners.add(listener);
  // 다른 탭에서 바꾼 것도 반영
  const onStorage = (e: StorageEvent) => {
    if (e.key === CHARACTER_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};
