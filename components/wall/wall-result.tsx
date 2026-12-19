"use client";

import Image from "next/image";
import { CheckIcon, CrossIcon } from "@/components/paper/icons";
import { Keycap } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { WALL_COPY, resultHeadline, retryButtonLabel } from "@/lib/wall/copy";
import type { WallMode } from "@/lib/wall/engine";
import type { WallBest } from "@/lib/wall/storage";
import { WALL_PACK_LABEL, type WallQuestion } from "@/lib/wall/types";
import { BOSS_STAMP_SRC } from "./assets";

export interface WallRunSummary {
  mode: WallMode;
  score: number;
  maxCombo: number;
  cleared: number;
  bossCleared: number;
  missed: readonly WallQuestion[];
}

/** 결과 화면 + 부딪힌 벽 복습 노트 */
export function WallResultView({
  summary,
  best,
  isNewBest,
  onAgain,
  onRetryMissed,
  onBack,
}: {
  summary: WallRunSummary;
  best: WallBest;
  isNewBest: boolean;
  onAgain: () => void;
  onRetryMissed: () => void;
  onBack: () => void;
}) {
  const stats = [
    { label: "점수", value: `${summary.score}` },
    { label: "최대 콤보", value: `${summary.maxCombo}` },
    { label: "뚫은 벽", value: `${summary.cleared}` },
  ];
  return (
    <main data-testid="wall-result" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-4 pb-10 lg:max-w-4xl lg:gap-7 lg:px-8 lg:pt-10">
      <SketchPanel className="relative flex flex-col items-center gap-3 p-5 text-center lg:p-8">
        {summary.bossCleared > 0 && (
          <div className="absolute -top-3 right-3 flex flex-col items-center lg:right-6">
            <Image src={BOSS_STAMP_SRC} alt="" width={96} height={96} className="stamp-press h-16 w-16 lg:h-24 lg:w-24" />
            <p className="font-hand text-sm font-bold text-danger">
              {WALL_COPY.bossCleared} {summary.bossCleared}
            </p>
          </div>
        )}
        <h1 className={`${titleClass} pr-16 text-3xl lg:pr-0 lg:text-5xl`}>{resultHeadline(summary)}</h1>
        {isNewBest && summary.mode === "normal" && <p className="font-hand text-lg font-bold text-danger">{WALL_COPY.newBest}</p>}
        <dl className="grid w-full grid-cols-3 gap-2">
          {stats.map((s) => (
            <div key={s.label} className="sketch-soft flex flex-col gap-0.5 px-2 py-2">
              <dt className="text-sm text-muted">{s.label}</dt>
              <dd className="font-mono text-plain-xl font-bold tabular-nums lg:text-plain-2xl">{s.value}</dd>
            </div>
          ))}
        </dl>
        {summary.mode === "normal" && (
          <p className="font-mono text-plain-sm text-muted tabular-nums">
            {WALL_COPY.bestTitle} {best.score}점 · 콤보 {best.maxCombo} · 벽 {best.clearedWalls}장
          </p>
        )}
        <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Keycap variant="primary" size="md" className="w-full" onClick={onAgain} data-testid="wall-again">
            {WALL_COPY.again}
          </Keycap>
          <Keycap size="md" className="w-full" onClick={onBack}>
            {WALL_COPY.backToPacks}
          </Keycap>
          {summary.missed.length > 0 && (
            <Keycap size="md" className="w-full sm:col-span-2" onClick={onRetryMissed} data-testid="wall-retry-missed">
              {retryButtonLabel(summary.missed.length)}
            </Keycap>
          )}
        </div>
      </SketchPanel>

      <SketchPanel className="flex flex-col gap-3 p-5 lg:p-7">
        <h2 className={`${titleClass} text-2xl`}>{WALL_COPY.reviewTitle}</h2>
        {summary.missed.length === 0 ? (
          <p className="text-sm text-muted">{WALL_COPY.reviewEmpty}</p>
        ) : (
          <ul data-testid="wall-review-list" className="flex flex-col gap-2.5">
            {summary.missed.map((q) => (
              <li key={q.id} data-testid="wall-review-item" className="sketch-soft flex flex-col gap-1 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans">
                  {q.options
                    .filter((o) => o !== q.answer)
                    .map((o) => (
                      <span key={o} className="flex items-center gap-1 text-plain-base text-muted line-through">
                        <CrossIcon className="h-4 w-4 text-danger" label="틀린 표기" />
                        {o}
                      </span>
                    ))}
                  <span className="flex items-center gap-1 text-plain-lg font-bold text-fg">
                    <CheckIcon className="h-4 w-4" label="바른 표기" />
                    {q.answer}
                  </span>
                  <span className="ml-auto rounded-md border border-border px-1.5 text-xs text-muted">{WALL_PACK_LABEL[q.category]}</span>
                </div>
                <p className="font-sans text-plain-sm break-keep text-fg">{q.rule}</p>
              </li>
            ))}
          </ul>
        )}
      </SketchPanel>
    </main>
  );
}
