"use client";

/**
 * 공용 바닥 배터리 2칸. 모두가 같은 배터리를 보고 먼저 친 사람이 줍는다.
 * - 새 배터리(key = spawnId)는 위에서 툭 떨어져 탄성 있게 안착한다(동작 줄이기면 페이드만).
 * - 주워진 직후 0.5초는 같은 높이의 빈 점선 칸(레이아웃 출렁임 없음).
 * - 급속 배터리(+2)는 손그림 번개 마크와 노란 강조 테두리.
 */
import { motion, useReducedMotion } from "motion/react";
import type { FloorSlot } from "@/lib/battery/engine";
import type { WordMatch } from "@/lib/battery/match";
import { MatchedWord, SparkMark, wordCardClass } from "./parts";

const SLOT_BOX = "relative h-12 min-w-0 lg:h-24";

export function FloorZone({ slots, matchOf }: { slots: readonly FloorSlot[]; matchOf: (word: string | null) => WordMatch | null }) {
  return (
    <section aria-label="바닥 배터리" className="grid grid-cols-2 gap-2 lg:mx-auto lg:w-full lg:max-w-3xl lg:gap-6">
      {slots.map((slot) => (
        <FloorSlotView key={slot.slotId} slot={slot} match={matchOf(slot.word)} />
      ))}
    </section>
  );
}

function FloorSlotView({ slot, match }: { slot: FloorSlot; match: WordMatch | null }) {
  const reduced = useReducedMotion() ?? false;
  const kind = slot.word === null ? "empty" : (slot.kind ?? "normal");
  return (
    <div
      data-testid="battery-floor-slot"
      data-slot={slot.slotId}
      data-spawn-id={slot.spawnId}
      data-kind={kind}
      data-fx-slot={slot.slotId}
      className={SLOT_BOX}
    >
      {slot.word === null ? (
        <div className="flex h-full items-center justify-center rounded-lg border-2 border-dashed border-border text-xs text-muted lg:text-base">
          <span aria-hidden>…</span>
          <span className="sr-only">새 배터리가 곧 떨어져요</span>
        </div>
      ) : (
        <motion.div
          key={slot.spawnId}
          initial={reduced ? { opacity: 0 } : { y: -36, opacity: 0, rotate: kind === "fast" ? -4 : 3 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          transition={reduced ? { duration: 0.15 } : { type: "spring", stiffness: 520, damping: 13, mass: 0.8 }}
          className={`flex h-full items-center gap-2 px-2 lg:gap-4 lg:px-5 ${wordCardClass(match !== null, kind === "fast")}`}
        >
          <span className="flex shrink-0 items-center font-sans text-plain-sm font-bold tabular-nums lg:text-plain-xl">
            {kind === "fast" ? <SparkMark className="h-4 w-4 lg:h-7 lg:w-7" /> : null}
            {kind === "fast" ? "+2" : "+1"}
          </span>
          <span data-testid="battery-floor-word" data-slot={slot.slotId} className="min-w-0 truncate text-plain-base lg:text-plain-2xl">
            <MatchedWord word={slot.word} match={match} />
          </span>
          <span className="sr-only">{kind === "fast" ? "급속 배터리" : "배터리"}</span>
        </motion.div>
      )}
    </div>
  );
}
