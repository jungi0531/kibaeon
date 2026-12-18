"use client";

import { useEffect, useState } from "react";

/** trigger 가 늘면 ms 동안 true. 계속 늘면 그때마다 다시 잰다 */
export function usePulse(trigger: number, ms: number): boolean {
  const [seen, setSeen] = useState(trigger);
  const [active, setActive] = useState(false);
  if (trigger !== seen) {
    setSeen(trigger);
    if (trigger > seen) setActive(true);
  }
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setActive(false), ms);
    return () => clearTimeout(timer);
  }, [active, trigger, ms]);
  return active;
}
