"use client";

import { useSyncExternalStore } from "react";
import { getKstDateKey } from "@/lib/daily/date";

/** 한국 자정을 넘겼는지 가끔 확인한다(탭으로 돌아올 때는 바로) */
const CHECK_MS = 30_000;

const subscribe = (onChange: () => void): (() => void) => {
  const timer = window.setInterval(onChange, CHECK_MS);
  const onVisible = () => {
    if (document.visibilityState === "visible") onChange();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
};

const getServerSnapshot = (): string | null => null;

/**
 * 오늘(한국 날짜) 키. 서버 렌더·하이드레이션 중에는 null(정적 페이지에 빌드 날짜가 굳지 않게).
 * 문자열이라 값이 같으면 다시 그리지 않는다.
 */
export function useKstToday(): string | null {
  return useSyncExternalStore(subscribe, getKstDateKey, getServerSnapshot);
}
