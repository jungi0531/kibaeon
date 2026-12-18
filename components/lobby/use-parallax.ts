"use client";

import { useEffect, type RefObject } from "react";
import { parallaxOffset } from "@/lib/ui/parallax";

/**
 * 마우스 패럴랙스: 포인터 장치(데스크톱)에서만, 움직임 줄이기 설정이면 끈다.
 * 영역(area) 위 포인터 위치로 layers 각각을 depth 만큼 옮긴다(--px/--py CSS 변수).
 * React 상태를 쓰지 않고 rAF 로 스타일만 바꿔 다시 그리지 않는다.
 */
export function useParallax(area: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = area.current;
    if (!el || typeof window.matchMedia !== "function") return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let pointer: { x: number; y: number } | null = null;

    const apply = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      el.querySelectorAll<HTMLElement>("[data-depth]").forEach((layer) => {
        const depth = Number(layer.dataset.depth);
        const { x, y } = pointer ? parallaxOffset(pointer, rect, depth) : { x: 0, y: 0 };
        layer.style.setProperty("--px", `${x}px`);
        layer.style.setProperty("--py", `${y}px`);
      });
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    const onMove = (e: PointerEvent) => {
      if (!fine.matches || reduce.matches || e.pointerType !== "mouse") return;
      pointer = { x: e.clientX, y: e.clientY };
      schedule();
    };
    const onLeave = () => {
      pointer = null;
      schedule();
    };

    // 영역보다 넓게(창 전체) 반응하되, 이동량은 영역 기준으로 잘린다
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [area]);
}
