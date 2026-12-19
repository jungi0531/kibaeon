"use client";

import { useSyncExternalStore } from "react";
import { playAreaStyle } from "@/lib/wall/viewport";

/**
 * visualViewport 의 높이·offsetTop(iOS 가상 키보드·주소창 변화). 서버·미지원 브라우저는 null.
 * 스냅샷은 문자열(원시값)이라 같은 값이면 다시 그리지 않는다.
 */
const subscribe = (onChange: () => void) => {
  const vv = window.visualViewport;
  vv?.addEventListener("resize", onChange);
  vv?.addEventListener("scroll", onChange);
  return () => {
    vv?.removeEventListener("resize", onChange);
    vv?.removeEventListener("scroll", onChange);
  };
};

const getSnapshot = (): string => {
  const vv = window.visualViewport;
  return vv ? `${Math.round(vv.height)}|${Math.round(vv.offsetTop)}` : "";
};

const getServerSnapshot = (): string => "";

export function useVisualViewport(): { top: number; height: number } | null {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (!snapshot) return null;
  const [height, offsetTop] = snapshot.split("|").map(Number);
  return playAreaStyle({ height, offsetTop });
}
