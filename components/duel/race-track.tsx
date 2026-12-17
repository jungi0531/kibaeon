"use client";

/**
 * 경기 중 달리기 트랙: 두 사람의 키캡 캐릭터가 진행률만큼 손그림 트랙을 달린다.
 * - 줄 순서·위치·자세는 lib/duel/race.ts 의 순수 함수가 정하고, 여기서는 그리기만 한다.
 * - 위치는 스프링으로 따라간다. 동작 줄이기면 스프링 없이 바로 그 자리.
 * - 진행률은 줄마다 progressbar(aria-valuenow)로 읽힌다. 캐릭터 그림은 화면 읽기에서 뺀다.
 * - 모바일: 이름 칸 + 얇은 줄 두 개(전체 약 110px). 데스크톱: 이름을 줄 위에, 넓은 줄.
 */
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { SketchRule } from "@/components/paper/sketch-panel";
import { characterById } from "@/lib/characters";
import type { ProgressInfo } from "@/lib/duel/machine";
import { HIT_SHOW_MS, HIT_THROTTLE_MS, TYPING_WINDOW_MS, laneState, opponentSlipped, type RaceLane } from "@/lib/duel/race";
import { PlayerName } from "./player-name";

const SPRING = { type: "spring", stiffness: 120, damping: 20 } as const;
const JUMP = { duration: 0 } as const;

/** trigger 가 늘면 ms 동안 true. 계속 늘면 그때마다 다시 잰다 */
function usePulse(trigger: number, ms: number): boolean {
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

/** 상대가 막 어긋나기 시작할 때마다 +1(흔들기). 흔들리는 동안(HIT_THROTTLE_MS)은 다시 세지 않는다 */
export function useSlipHits(info: ProgressInfo | undefined): number {
  const [prev, setPrev] = useState(info);
  const [hits, setHits] = useState(0);
  const [cooling, setCooling] = useState(false);
  if (info !== prev) {
    setPrev(info);
    if (!cooling && opponentSlipped(prev, info)) {
      setHits(hits + 1);
      setCooling(true);
    }
  }
  useEffect(() => {
    if (!cooling) return;
    const timer = setTimeout(() => setCooling(false), HIT_THROTTLE_MS);
    return () => clearTimeout(timer);
  }, [cooling]);
  return hits;
}

export function RaceTrack({
  lanes,
  hits,
  dimmed,
  className = "",
}: {
  lanes: RaceLane[];
  /** playerId → 맞은 횟수 */
  hits: Readonly<Record<string, number>>;
  /** 연결이 끊긴 사람(흐리게) */
  dimmed?: string | null;
  className?: string;
}) {
  return (
    <div role="group" aria-label="진행 상황" className={`flex flex-col gap-1.5 [--char:48px] lg:gap-3 lg:[--char:88px] ${className}`}>
      {lanes.map((lane) => (
        <Lane key={lane.playerId} lane={lane} hits={hits[lane.playerId] ?? 0} dimmed={dimmed === lane.playerId} />
      ))}
    </div>
  );
}

function Lane({ lane, hits, dimmed }: { lane: RaceLane; hits: number; dimmed: boolean }) {
  const reduced = useReducedMotion() ?? false;
  const typing = usePulse(lane.keystrokes, TYPING_WINDOW_MS);
  const hit = usePulse(hits, HIT_SHOW_MS);
  const state = laneState({ finished: lane.finished, first: lane.first, hit, typing });
  const percent = Math.round(lane.progress * 100);
  const status = lane.finished ? "완주" : `${percent}%`;

  return (
    <div
      className={`grid grid-cols-[3.75rem_minmax(0,1fr)] items-end gap-2 lg:grid-cols-1 lg:gap-0.5 ${dimmed ? "opacity-50" : ""}`}
    >
      <div className="flex min-w-0 flex-col pb-1 text-xs leading-tight lg:flex-row lg:items-baseline lg:justify-between lg:gap-3 lg:pb-0 lg:text-sm">
        <PlayerName name={lane.name} isMe={lane.isMe} className="font-semibold" />
        <span className="text-[11px] text-muted tabular-nums lg:text-sm" aria-hidden>
          {status}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={`${lane.isMe ? `${lane.name} (나)` : lane.name} 진행률`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={status}
        className="relative h-[calc(var(--char)*0.9+4px)]"
      >
        <StartMark />
        <div className="absolute inset-x-0 bottom-0">
          <SketchRule />
        </div>
        <FinishFlag />
        {/* 캐릭터가 달리는 칸: 진행률 1 이면 캐릭터 오른쪽 끝이 결승선에 닿는다 */}
        <div className="absolute inset-y-0 left-1 right-[calc(var(--char)+0.625rem)]">
          <motion.div
            aria-hidden
            className="absolute bottom-0.5 w-[var(--char)]"
            initial={false}
            animate={{ left: `${lane.progress * 100}%` }}
            transition={reduced ? JUMP : SPRING}
          >
            <KeycapCharacter
              state={state}
              character={lane.character}
              keystrokes={lane.keystrokes}
              hits={hits}
              name={characterById(lane.character).label}
            />
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/** 출발선: 연필로 그은 짧은 세로줄 두 번 */
function StartMark() {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 8 40" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-3/5 w-2 text-muted">
      <path d="M3 1 C3.6 12 2.4 26 3.2 39" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d="M6 3 C6.4 14 5.6 28 6.2 39" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** 결승선: 장대 + 체크무늬 깃발(손그림) */
function FinishFlag() {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 20 60"
      preserveAspectRatio="xMinYMax meet"
      className="absolute right-0 bottom-0 h-full w-3.5 overflow-visible text-fg lg:w-5"
    >
      {/* 깃발 천: 2×2 체크 */}
      <path d="M3.4 3.2 C7 2.4 10.6 4.4 14 3.4 L14.4 9 C11 10 7.4 8 3.6 8.8 Z" className="fill-surface" />
      <path d="M3.5 6 C5.2 5.7 7 5.8 8.9 6.1 L9 8.6 C7.2 8.2 5.4 8.4 3.6 8.8 Z" className="fill-current" />
      <path d="M8.8 3.6 C10.6 4 12.3 3.9 14 3.4 L14.2 6.2 C12.4 6.6 10.6 6.4 8.9 6.1 Z" className="fill-current" />
      <path
        d="M3.4 3.2 C7 2.4 10.6 4.4 14 3.4 L14.4 9 C11 10 7.4 8 3.6 8.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* 장대 = 결승선 */}
      <path d="M3.4 2 C3.1 20 3.8 40 3.3 59.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
