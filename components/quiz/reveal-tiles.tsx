"use client";

import { motion, useReducedMotion } from "motion/react";
import { hintSlotsDetailed, type HintSlotKind } from "@/lib/quiz/chosung";
import { REVEAL_HOLD_MS, REVEAL_STEP_MS } from "@/lib/quiz/config";
import { formatEumhunSlot } from "@/lib/quiz/view";
import type { IdiomReadings } from "@/lib/words/idioms";

const TILE_SIZE = "h-14 w-14 sm:h-16 sm:w-16 lg:h-20 lg:w-20";
/** 키캡 4칸과 한자 줄이 같은 폭을 쓰도록 같은 간격 */
const ROW_GAP = "gap-2 sm:gap-3 lg:gap-4";

const HINT_TONE: Record<HintSlotKind, string> = {
  hidden: "border-dashed border-border bg-bg/70 text-muted/60",
  chosung: "border-fg bg-surface text-fg shadow-[0_3px_0_var(--color-key-side)]",
  char: "border-accent bg-accent/25 text-fg ring-2 ring-accent/40 shadow-[0_3px_0_var(--color-key-primary-side)]",
};

/**
 * 4글자 사자성어 키캡 타일.
 * - 문제 출제 중: □ → 초성(1단계) → 앞글자부터 전체 음절(2단계, 3글자까지). 세 상태는 모양이 다르다
 * - 정답 공개(reveal): 100ms Hold 후 85ms 간격으로 앞에서부터 톡-톡-톡-톡 강조('뜬-뜬-뜬-뜬!')
 *   바로 아래 4열로 한자와 훈·음을 보여 준다
 * - prefers-reduced-motion: reduce 시 즉시 공개
 */
export function RevealTiles({
  word,
  hanja = "",
  eumhun = null,
  questionKey,
  phase,
  elapsedMs,
  solved,
}: {
  word: string;
  hanja?: string;
  eumhun?: IdiomReadings | null;
  questionKey: string;
  phase: "question" | "reveal";
  elapsedMs: number;
  solved: boolean;
}) {
  const reduced = useReducedMotion();
  const chars = Array.from(word);
  const hints = hintSlotsDetailed(word, elapsedMs);
  const hanjaChars = Array.from(hanja);
  const showHanja = phase === "reveal" && eumhun !== null && hanjaChars.length === chars.length;

  return (
    <div className="flex flex-col items-center gap-2 sm:gap-2.5">
      <div
        data-testid="quiz-tiles"
        data-phase={phase}
        className={"flex items-center justify-center " + ROW_GAP}
        aria-label={phase === "reveal" ? "정답 " + word : "힌트 " + hints.map((h) => h.char).join(" ")}
      >
        {chars.map((ch, i) => {
          if (phase === "reveal") {
            const delaySec = reduced ? 0 : (REVEAL_HOLD_MS + i * REVEAL_STEP_MS) / 1000;
            const tileTone = solved
              ? "border-key-primary-edge bg-key-primary text-key-primary-ink shadow-[0_4px_0_var(--color-key-primary-side)]"
              : "border-fg/60 bg-key text-fg shadow-[0_4px_0_var(--color-key-side)]";
            return (
              <motion.div
                key={questionKey + "-reveal-" + i}
                initial={reduced ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0.35, scale: 0.84, y: 5 }}
                animate={reduced ? { opacity: 1, scale: 1, y: 0 } : { opacity: 1, scale: [0.84, 1.13, 1], y: [5, -6, 0] }}
                transition={reduced ? { duration: 0 } : { delay: delaySec, duration: 0.24, ease: "easeOut" }}
                className={
                  "flex items-center justify-center rounded-xl border-2 font-hand text-3xl font-bold select-none sm:text-4xl lg:text-5xl " +
                  TILE_SIZE +
                  " " +
                  tileTone
                }
              >
                {ch}
              </motion.div>
            );
          }

          const slot = hints[i] ?? { char: "□", kind: "hidden" as const };
          const shown = slot.kind !== "hidden";
          return (
            <motion.div
              key={questionKey + "-hint-" + i + "-" + slot.kind + "-" + slot.char}
              data-kind={slot.kind}
              initial={shown && !reduced ? { scale: slot.kind === "char" ? 0.78 : 0.86, y: 3 } : false}
              animate={{ scale: 1, y: 0 }}
              transition={{ duration: slot.kind === "char" ? 0.22 : 0.16, ease: "easeOut" }}
              className={
                "flex items-center justify-center rounded-xl border-2 font-hand font-bold select-none " +
                TILE_SIZE +
                " " +
                (slot.kind === "char" ? "text-3xl sm:text-4xl lg:text-5xl " : "text-2xl sm:text-3xl lg:text-4xl ") +
                HINT_TONE[slot.kind]
              }
            >
              {shown ? slot.char : ""}
            </motion.div>
          );
        })}
      </div>

      {showHanja && eumhun && (
        <div data-testid="quiz-hanja-row" className={"grid grid-cols-4 " + ROW_GAP} aria-label={"한자 " + hanja}>
          {eumhun.map((reading, i) => (
            <div key={questionKey + "-hanja-" + i} className="flex w-14 flex-col items-center text-center sm:w-16 lg:w-20">
              <span lang="zh-Hant" className="font-sans text-plain-xl leading-none font-bold text-fg sm:text-plain-2xl">
                {hanjaChars[i]}
              </span>
              <span className="mt-1 w-full font-sans text-plain-xs leading-tight break-keep [overflow-wrap:anywhere] text-muted">
                {formatEumhunSlot(reading)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
