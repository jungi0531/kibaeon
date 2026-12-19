"use client";

import Image from "next/image";
import { DuelHeader } from "@/components/duel/page-header";
import { Keycap } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { WALL_COPY, retryButtonLabel } from "@/lib/wall/copy";
import type { WallBest } from "@/lib/wall/storage";
import { WALL_HERO_ALT, WALL_HERO_SRC } from "./assets";
import { WALL_PACKS, WALL_PACK_LABEL, type WallPack } from "@/lib/wall/types";


/** 손그림 히어로. 밝은 종이 그림이라 다크 모드에서도 밝은 종이 매트(arena-paper-surface) 위에 페이지 잉크 테두리로 둔다 */
export function WallHero({ priority = false, sizes, className = "" }: { priority?: boolean; sizes: string; className?: string }) {
  return (
    <div className={`arena-paper-surface overflow-hidden rounded-lg border-2 bg-bg ${className}`} style={{ borderColor: "var(--page-ink)" }}>
      <Image src={WALL_HERO_SRC} alt={WALL_HERO_ALT} width={1280} height={720} priority={priority} sizes={sizes} className="block aspect-video h-auto w-full object-cover" />
    </div>
  );
}

/** 그리기만(테스트·서버 렌더용) */
export function WallIntroView({
  pack,
  onPack,
  onStart,
  best,
  savedMissed,
  onRetrySaved,
}: {
  pack: WallPack;
  onPack: (pack: WallPack) => void;
  onStart: () => void;
  best: WallBest;
  savedMissed: number;
  onRetrySaved: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-4 pb-10 lg:max-w-5xl lg:gap-8 lg:px-8 lg:pt-10">
      <DuelHeader title={WALL_COPY.title} demoNote={false} />
      <p className="-mt-3 text-sm text-muted lg:-mt-5 lg:text-base">{WALL_COPY.intro}</p>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <WallHero priority sizes="(min-width: 1024px) 560px, 100vw" />
          <ul className="flex flex-col gap-1.5 font-sans text-plain-sm break-keep text-fg lg:text-plain-base">
            <li>· {WALL_COPY.howAuto}</li>
            <li>· {WALL_COPY.howTypo}</li>
            <li>· {WALL_COPY.howBoss}</li>
          </ul>
        </div>

        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-7">
          <h2 className={`${titleClass} text-2xl lg:text-3xl`}>{WALL_COPY.packTitle}</h2>
          <div className="grid grid-cols-2 gap-2.5" role="group" aria-label={WALL_COPY.packTitle}>
            {WALL_PACKS.map((p) => (
              <Keycap
                key={p}
                size="md"
                variant={p === pack ? "primary" : "default"}
                aria-pressed={p === pack}
                data-testid={`wall-pack-${p}`}
                onClick={() => onPack(p)}
              >
                {WALL_PACK_LABEL[p]}
              </Keycap>
            ))}
          </div>
          <Keycap variant="primary" size="lg" className="w-full" data-testid="wall-start" onClick={onStart}>
            {WALL_COPY.start}
          </Keycap>
          {savedMissed > 0 && (
            <Keycap size="sm" className="w-full" data-testid="wall-retry-saved" onClick={onRetrySaved}>
              {WALL_COPY.savedMissedPrefix} · {retryButtonLabel(savedMissed)}
            </Keycap>
          )}
          <div className="sketch-soft flex flex-col gap-1 px-3 py-2.5" data-testid="wall-best">
            <p className="font-hand text-base font-bold">{WALL_COPY.bestTitle}</p>
            {best.score > 0 ? (
              <p className="font-mono text-plain-sm text-fg tabular-nums">
                {best.score}점 · 최대 콤보 {best.maxCombo} · 벽 {best.clearedWalls}장
              </p>
            ) : (
              <p className="text-sm text-muted">{WALL_COPY.bestEmpty}</p>
            )}
          </div>
        </SketchPanel>
      </div>
    </main>
  );
}
