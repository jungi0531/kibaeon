"use client";

import { motion, useReducedMotion } from "motion/react";
import { hintSlots } from "@/lib/quiz/chosung";
import { REVEAL_HOLD_MS, REVEAL_STEP_MS } from "@/lib/quiz/config";

/**
 * 4글자 사자성어 키캡 타일.
 * - 문제 출제 중: □ □ □ □ → 시간 경과에 따라 초성 1글자씩 순차 공개
 * - 정답 공개(reveal): 100ms Hold 후 85ms 간격으로 앞에서부터 톡-톡-톡-톡 강조('뜬-뜬-뜬-뜬!')
 * - prefers-reduced-motion: reduce 시 즉시 공개
 */
export function RevealTiles({
  word,
  questionKey,
  phase,
  elapsedMs,
  solved,
}: {
  word: string;
  questionKey: string;
  phase: "question" | "reveal";
  elapsedMs: number;
  solved: boolean;
}) {
  const reduced = useReducedMotion();
  const chars = Array.from(word);
  const hints = hintSlots(word, elapsedMs);

  return (
    <div
      data-testid="quiz-tiles"
      data-phase={phase}
      className="flex items-center justify-center gap-2 sm:gap-3 lg:gap-4"
      aria-label={phase === "reveal" ? "정답 " + word : "초성 힌트 " + hints.join(" ")}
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
                "flex h-14 w-14 items-center justify-center rounded-xl border-2 font-hand text-3xl font-bold select-none sm:h-16 sm:w-16 sm:text-4xl lg:h-20 lg:w-20 lg:text-5xl " +
                tileTone
              }
            >
              {ch}
            </motion.div>
          );
        }

        const slot = hints[i] ?? "□";
        const isHintShown = slot !== "□";
        return (
          <motion.div
            key={questionKey + "-hint-" + i + "-" + slot}
            initial={isHintShown && !reduced ? { scale: 0.86, y: 3 } : false}
            animate={{ scale: 1, y: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className={
              "flex h-14 w-14 items-center justify-center rounded-xl border-2 font-hand text-2xl font-bold select-none sm:h-16 sm:w-16 sm:text-3xl lg:h-20 lg:w-20 lg:text-4xl " +
              (isHintShown
                ? "border-fg bg-surface text-fg shadow-[0_3px_0_var(--color-key-side)]"
                : "border-dashed border-border bg-bg/70 text-muted/60")
            }
          >
            {isHintShown ? slot : ""}
          </motion.div>
        );
      })}
    </div>
  );
}
