"use client";

/**
 * 벽 뚫기 로컬 기록 읽기(useSyncExternalStore). 스냅샷은 localStorage 의 원문 문자열이라 같은 값이면 다시 그리지 않는다.
 * 검증·직렬화는 lib/wall/storage.ts 의 순수 함수가 한다. 저장한 뒤 WALL_RECORDS_EVENT 를 보내 같은 탭도 갱신한다.
 */
import { useSyncExternalStore } from "react";
import type { WallDevice } from "@/lib/wall/engine";
import { MISSED_STORAGE_KEY, bestStorageKey, parseBest, parseMissedIds, type KeyValueStore } from "@/lib/wall/storage";

export const WALL_RECORDS_EVENT = "kibaeon:wall-records";

export const browserStore = (): KeyValueStore | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(WALL_RECORDS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(WALL_RECORDS_EVENT, onChange);
  };
};

const read = (key: string): string | null => {
  try {
    return browserStore()?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

export const notifyWallRecords = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WALL_RECORDS_EVENT));
};

export function useWallBest(device: WallDevice) {
  const raw = useSyncExternalStore(subscribe, () => read(bestStorageKey(device)), () => null);
  return parseBest(raw);
}

export function useSavedMissedIds() {
  const raw = useSyncExternalStore(subscribe, () => read(MISSED_STORAGE_KEY), () => null);
  return parseMissedIds(raw);
}
