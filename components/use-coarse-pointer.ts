"use client";

import { useSyncExternalStore } from "react";

/** 주 입력이 손가락(터치 기기)인지. 서버·첫 하이드레이션은 false(데스크톱 문구), 이후 실제 값으로 바뀐다 */
const QUERY = "(pointer: coarse)";

const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia?.(QUERY);
  mq?.addEventListener("change", onChange);
  return () => mq?.removeEventListener("change", onChange);
};
const getSnapshot = () => window.matchMedia?.(QUERY).matches ?? false;
const getServerSnapshot = () => false;

export const useCoarsePointer = () => useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
