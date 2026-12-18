"use client";

import { useEffect } from "react";
import { DARK_SCHEME_QUERY, applyTheme, getThemeMode, subscribeThemeMode } from "@/lib/theme";

/**
 * 루트 layout 에 한 번 두는 테마 동기화(그리는 것 없음).
 * 첫 페인트 전 적용은 THEME_BOOT_SCRIPT 가 하고, 여기서는 그 뒤의 변화를 맡는다:
 * 설정 창에서 고르기(같은 탭), 다른 탭에서 바꾸기(storage), 기기 다크 모드 전환(matchMedia).
 * 하이드레이션 첫 렌더의 서버 값("system")으로 덮어쓰지 않도록 훅 값 대신 매번 저장소를 직접 읽는다.
 */
export function ThemeSync() {
  useEffect(() => {
    const apply = () => applyTheme(document, getThemeMode());
    apply();
    const unsubscribe = subscribeThemeMode(apply);
    const media = window.matchMedia?.(DARK_SCHEME_QUERY);
    media?.addEventListener("change", apply);
    return () => {
      unsubscribe();
      media?.removeEventListener("change", apply);
    };
  }, []);
  return null;
}
