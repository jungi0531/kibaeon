"use client";

import { useEffect } from "react";
import { playKeySound, preloadSounds, prepareSound } from "@/lib/sound";

/**
 * 모든 키캡(.keycap) 버튼·링크를 누르는 순간 키 소리를 낸다.
 * - pointerdown 에서 내서 화면이 바로 넘어가도 소리가 끊기지 않는다.
 * - 소리 켜짐/꺼짐·음량은 playKeySound 가 현재 설정을 따른다.
 * - 키보드로 누를 때(Enter·Space)는 click(detail 0)에서 낸다.
 * 키캡마다 따로 소리를 붙이지 않고 루트 레이아웃에 한 번만 둔다.
 */
export function KeycapSound() {
  useEffect(() => {
    // 첫 누름부터 소리가 나도록 페이지가 열릴 때 미리 받아 디코딩해 둔다
    preloadSounds();
    const keycapOf = (target: EventTarget | null): Element | null => {
      if (!(target instanceof Element)) return null;
      const el = target.closest(".keycap");
      if (!el || el.matches(":disabled") || el.getAttribute("aria-disabled") === "true") return null;
      return el;
    };
    const play = () => {
      prepareSound();
      playKeySound();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (keycapOf(e.target)) play();
    };
    const onClick = (e: MouseEvent) => {
      if (e.detail !== 0) return;
      if (keycapOf(e.target)) play();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  return null;
}
