/**
 * 내가 만든 방 기억하기. sessionStorage 에 두어 같은 탭에서 새로고침(F5)해도 방장이 다시 들어갈 수 있다.
 * 초대 링크를 받은 다른 탭·기기에는 없다. sessionStorage 를 쓸 수 없으면(사생활 보호 모드 등) 메모리에만 둔다.
 */
import { CREATED_FLAG, createdRoomKey, isCreatedFlag, type RoomMode } from "./created-room";

const memory = new Set<string>();

const sessionStore = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

export const rememberCreatedRoom = (mode: RoomMode, code: string): void => {
  const key = createdRoomKey(mode, code);
  if (key === null) return;
  memory.add(key);
  try {
    sessionStore()?.setItem(key, CREATED_FLAG);
  } catch {
    // 저장 불가: 이 페이지가 살아 있는 동안은 메모리로 충분하다
  }
};

export const isCreatedRoom = (mode: RoomMode, code: string): boolean => {
  const key = createdRoomKey(mode, code);
  if (key === null) return false;
  if (memory.has(key)) return true;
  try {
    return isCreatedFlag(sessionStore()?.getItem(key) ?? null);
  } catch {
    return false;
  }
};
