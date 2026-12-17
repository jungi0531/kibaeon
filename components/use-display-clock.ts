"use client";

import { useEffect, useRef, useState } from "react";
import { createDisplayTicker, type ClockKeyOf } from "@/lib/clock";

/**
 * 화면 표시용 현재 시각.
 * active 인 동안 requestAnimationFrame 으로 돌며, keyOf(지금) 가 바뀔 때만 다시 그린다.
 * active 가 false 가 되거나 언마운트되면 루프를 멈춘다.
 * 표시 전용이다. 기록·판정 시간은 여기에 의존하지 않는다.
 */
export function useDisplayClock(active: boolean, keyOf: ClockKeyOf): number {
  const [now, setNow] = useState(() => Date.now());
  const keyOfRef = useRef(keyOf);
  useEffect(() => {
    keyOfRef.current = keyOf;
  });

  useEffect(() => {
    if (!active) return;
    const ticker = createDisplayTicker((t) => keyOfRef.current(t));
    let frame = 0;
    const loop = () => {
      const t = Date.now();
      if (ticker.step(t)) setNow(t);
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(frame);
  }, [active]);

  return now;
}
