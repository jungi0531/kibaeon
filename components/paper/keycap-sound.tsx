"use client";

import { useEffect } from "react";
import { playKeySound, preloadSounds, prepareSound, unlockSounds } from "@/lib/sound";
import { AUDIO_UNLOCK_EVENTS } from "@/lib/sound/unlock-events";

/**
 * 모든 키캡(.keycap) 버튼·링크를 누르는 순간 키 소리를 낸다.
 * - pointerdown 에서 내서 화면이 바로 넘어가도 소리가 끊기지 않는다.
 * - 소리 켜짐/꺼짐·음량은 playKeySound 가 현재 설정을 따른다.
 * - 키보드로 누를 때(Enter·Space)는 click(detail 0)에서 낸다.
 * - 어떤 누름·키 입력·터치 끝·클릭이든(AUDIO_UNLOCK_EVENTS), 그리고 탭으로 돌아올 때 잠든 오디오(suspended/interrupted)를 깨운다.
 *   시작·준비·재대결 버튼을 누르는 순간 깨어나므로 곧 이어지는 카운트다운 효과음도 모바일·사파리에서 난다.
 *   연습·대결 타자 소리도 같은 오디오를 쓰므로 함께 살아난다.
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
    const onVisible = () => {
      if (document.visibilityState === "visible") unlockSounds();
    };
    // 깨우기를 먼저 등록해 같은 누름의 키 소리보다 앞서 돈다
    for (const type of AUDIO_UNLOCK_EVENTS) document.addEventListener(type, unlockSounds, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      for (const type of AUDIO_UNLOCK_EVENTS) document.removeEventListener(type, unlockSounds, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);
  return null;
}
