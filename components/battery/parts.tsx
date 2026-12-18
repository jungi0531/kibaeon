"use client";

/**
 * 배터리 쟁탈전 작은 조각: 입력과 일치한 글자를 강조한 단어, 10칸 게이지, 칸 숫자, 손그림 배터리 마크,
 * +1/+2/-1 플로팅 숫자, 잠든(방전) 키캡 캐릭터. 색은 테마 토큰만, 그림은 코드(SVG)로 그린다.
 */
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { MIRROR, PIVOT, VIEWBOX } from "@/components/character/keycap-character/geometry";
import { Arm, BlinkEyes, KeycapBody, Leg, MOUTHS } from "@/components/character/keycap-character/parts";
import { FULL_BATTERY } from "@/lib/battery/engine";
import type { WordMatch } from "@/lib/battery/match";
import { GAUGE_CELLS, batteryGaugeCells, powerLevel } from "@/lib/battery/view";
import type { CharacterId } from "@/lib/characters";

/** 단어: 맞은 글자는 진하게 칠하고, 조합 중인 다음 글자는 점선 밑줄("입력 중") */
export function MatchedWord({ word, match, className = "" }: { word: string; match: WordMatch | null; className?: string }) {
  return (
    <span className={`inline-flex font-sans font-bold tracking-wide ${className}`}>
      {Array.from(word).map((ch, i) => {
        const done = match !== null && i < match.chars;
        const typing = match !== null && match.partial && i === match.chars;
        return (
          <span
            key={i}
            data-matched={done ? "" : undefined}
            className={done ? "rounded-sm bg-accent text-fg" : typing ? "underline decoration-dashed decoration-2 underline-offset-4" : ""}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}

/** 단어 카드 테두리: 입력과 일치하면 굵은 잉크 선, 아니면 옅은 선. 급속 배터리는 노란 강조 */
export const wordCardClass = (matched: boolean, fast = false) =>
  `rounded-lg border-2 transition-colors ${
    matched
      ? `border-fg shadow-[0_2px_0_var(--color-fg)] ${fast ? "bg-accent/25" : "bg-surface"}`
      : fast
        ? "border-accent bg-accent/15"
        : "border-border bg-surface"
  }`;

/** 배터리 10칸 비율 게이지(0~15칸을 10칸에 매핑). 칸이 차면 통통 커지고, 빠지면 툭 작아진다. 저전력이면 위험 색 */
export function BatteryGauge({ battery, className = "", cellClass = "h-2 w-1.5 lg:h-3 lg:w-2.5" }: { battery: number; className?: string; cellClass?: string }) {
  const reduced = useReducedMotion() ?? false;
  const low = powerLevel(battery) === "low";
  const filledCount = batteryGaugeCells(battery);
  return (
    <span aria-hidden data-testid="battery-gauge" data-filled={filledCount} className={`inline-flex items-end gap-[2px] ${className}`}>
      {Array.from({ length: GAUGE_CELLS }, (_, i) => {
        const filled = i < filledCount;
        return (
          <motion.span
            key={i}
            initial={false}
            animate={{ scaleY: filled ? 1 : 0.55, opacity: filled ? 1 : 0.45 }}
            transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 600, damping: 12 }}
            className={`origin-bottom rounded-[2px] border ${cellClass} ${filled ? (low ? "border-danger bg-danger" : "border-fg bg-accent") : "border-border bg-transparent"}`}
          />
        );
      })}
    </span>
  );
}

/** 칸 숫자 "5/15" (헤드리스 확인용 data-player) */
export function BatteryCount({ playerId, battery, className = "" }: { playerId: string; battery: number; className?: string }) {
  return (
    <span className={`font-sans font-semibold tabular-nums ${className}`}>
      <span data-testid="battery-count" data-player={playerId} data-battery={battery}>
        {battery}
      </span>
      <span aria-hidden className="text-muted">
        /{FULL_BATTERY}
      </span>
      <span className="sr-only">칸</span>
    </span>
  );
}

/** 손그림 배터리 마크. 저전력이면 빨갛게 깜빡(동작 줄이기에서는 깜빡이지 않음), 방전이면 빈 칸 */
export function BatteryMark({ battery, className = "h-4 w-6" }: { battery: number; className?: string }) {
  const level = powerLevel(battery);
  const fill = Math.max(0, Math.min(1, battery / FULL_BATTERY));
  const tone = level === "ok" ? "text-fg" : level === "low" ? "text-danger motion-safe:animate-pulse" : "text-muted";
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 30 18" className={`${tone} ${className}`}>
      <path d="M2.2 3.1c7-.6 15.6-.5 22.4.1.6 3.9.5 8.1-.1 11.9-7.2.5-15.2.6-22.2-.1-.6-3.9-.6-8 .0-11.9Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M26 6.6c1 .1 1.6.1 2 .3.2 1.5.2 3 0 4.4-.5.2-1.1.2-2 .3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {fill > 0 && <rect x="4.2" y="5" width={18.6 * fill} height="8" rx="1" fill="currentColor" opacity="0.85" />}
    </svg>
  );
}

/** 손그림 번개 마크(급속 배터리·줍기 스파크) */
export function SparkMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 24 24" className={className}>
      <path d="M13.6 2.6 5.4 13.6l5.8.3-1.5 7.8 8.8-11.4-6-.2 1.1-7.5Z" fill="var(--color-accent)" stroke="var(--color-fg)" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** 칸 변화 플로팅 숫자(+1·+2·-1). 레이아웃을 밀지 않게 absolute, 바뀔 때마다 key 로 다시 재생 */
export function FloatDelta({ delta, playKey, className = "" }: { delta: number; playKey: number; className?: string }) {
  const reduced = useReducedMotion() ?? false;
  if (playKey === 0 || delta === 0) return null;
  return (
    <motion.span
      key={playKey}
      aria-hidden
      initial={{ opacity: 0, y: 4 }}
      animate={reduced ? { opacity: [0, 1, 0] } : { opacity: [0, 1, 1, 0], y: [4, -10, -16, -22] }}
      transition={{ duration: 0.9, ease: "easeOut" }}
      className={`pointer-events-none absolute font-hand text-xl font-bold lg:text-3xl ${delta > 0 ? "text-fg" : "text-danger"} ${className}`}
    >
      {delta > 0 ? `+${delta}` : delta}
    </motion.span>
  );
}

const SIDES = ["left", "right"] as const;

/** 방전돼 눈 감고 잠든 키캡 캐릭터(정지 그림 + 졸음 표시). 기존 부위 그림을 그대로 쓴다 */
export function SleepyCharacter({ character, className = "" }: { character: CharacterId; className?: string }) {
  const Mouth = MOUTHS[character];
  const mirrored = (side: (typeof SIDES)[number], node: ReactNode) => (side === "right" ? <g transform={MIRROR}>{node}</g> : node);
  return (
    <span className={`relative block ${className}`}>
      <svg
        aria-hidden
        focusable="false"
        viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
        overflow="visible"
        className="block h-auto w-full"
      >
        <g transform={`rotate(6 ${PIVOT.feet.x} ${PIVOT.feet.y}) translate(0 18)`}>
          {SIDES.map((side) => (
            <g key={`leg-${side}`}>{mirrored(side, <Leg />)}</g>
          ))}
          {SIDES.map((side) => (
            <g key={`arm-${side}`}>{mirrored(side, <g transform={`rotate(14 ${PIVOT.shoulder.x} ${PIVOT.shoulder.y})`}><Arm /></g>)}</g>
          ))}
          <KeycapBody />
          <g transform="translate(0 10)">
            <Mouth />
            <BlinkEyes />
          </g>
        </g>
      </svg>
      <span aria-hidden className="absolute -top-1 right-0 font-hand text-xs leading-none text-muted lg:text-lg">
        Zz
      </span>
    </span>
  );
}
