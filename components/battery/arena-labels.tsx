"use client";

/**
 * 아레나의 고정 라벨·배터리(움직이지 않는 층). 단어 라벨은 좌석/바닥 슬롯에 붙어 있고 캐릭터를 따라다니지 않는다.
 * z-index: 바닥 배터리 10 < (캐릭터 20~30) < 고정 단어 라벨 40.
 * - 상대 좌석 라벨: 모바일은 위에서부터 [이름 → 공격 단어 → 캐릭터 → 5/10] 한 줄씩(좁은 무대에서 이웃 좌석·배터리와 겹치지 않게).
 *   데스크톱은 이름(캐릭터 위), 칸 숫자 "5/10" + 배터리 마크 + 게이지(캐릭터 오른쪽), 공격 단어(캐릭터 아래).
 *   1~2칸 저전력은 빨간 점멸(data-low-power), 0칸은 흐리게(data-drained, "방전"/"나갔어요").
 * - 바닥 슬롯: 손그림 배터리(급속은 번개 + 노란 강조, 빈 칸은 점선) + 아래에 "+1 단어" 라벨.
 * 위치는 정규화 좌표(%)로 고정한다(애니메이션하지 않음). 감싸는 요소는 z-index·transform 이 없어 쌓임 맥락을 만들지 않는다.
 */
import { motion, useReducedMotion } from "motion/react";
import type { CSSProperties } from "react";
import { PlayerName } from "@/components/duel/player-name";
import type { Point } from "@/lib/battery/arena";
import { isAlive, type BatteryPlayer, type FloorSlot } from "@/lib/battery/engine";
import type { WordMatch } from "@/lib/battery/match";
import { powerLevel } from "@/lib/battery/view";
import { BatteryCount, BatteryGauge, BatteryMark, FloatDelta, MatchedWord, SparkMark, wordCardClass } from "./parts";

const at = (p: Point): CSSProperties => ({ left: `${p.x}%`, top: `${p.y}%` });

export interface DeltaFx {
  delta: number;
  deltaKey: number;
}

export const NO_DELTA: DeltaFx = { delta: 0, deltaKey: 0 };

const seatAttrs = (player: BatteryPlayer) => {
  const level = powerLevel(player.battery);
  return {
    "data-fx-card": player.playerId,
    "data-low-power": level === "low" ? "true" : undefined,
    "data-drained": level === "drained" ? "true" : undefined,
  };
};

/** 상대 좌석 라벨 */
export function OpponentSeatLabel({
  player,
  name,
  point,
  actorSize,
  match,
  fx,
}: {
  player: BatteryPlayer;
  name: string;
  point: Point;
  actorSize: number;
  match: WordMatch | null;
  fx: DeltaFx;
}) {
  const alive = isAlive(player);
  const half = actorSize / 2;
  const halfVar = { "--half": `${half}px` } as CSSProperties;
  return (
    <div {...seatAttrs(player)} data-seat="opponent" className={`absolute h-0 w-0 ${alive ? "" : "opacity-60 grayscale"}`} style={at(point)}>
      {/* 이름: 모바일은 공격 단어 위(half+30), 데스크톱은 캐릭터 바로 위(half+1) */}
      <span
        data-seat-part="name"
        className="absolute bottom-[calc(var(--half)+30px)] z-40 w-max max-w-28 -translate-x-1/2 rounded-full bg-[#fbf6ea]/92 px-1.5 shadow-[0_1px_0_rgba(58,45,33,0.08)] backdrop-blur-[1px] lg:bottom-[calc(var(--half)+1px)] lg:max-w-44 lg:rounded-none lg:bg-transparent lg:px-0 lg:py-0 lg:shadow-none lg:backdrop-blur-none"
        style={halfVar}
      >
        <PlayerName name={name} isMe={false} className="text-[11px] leading-tight lg:text-base" />
      </span>
      {/* 칸 숫자: 모바일은 캐릭터 아래 한 줄(좌석끼리·화면 끝과 겹치지 않게), 데스크톱은 캐릭터 오른쪽 + 게이지 */}
      <span
        data-seat-part="count"
        className="absolute top-[calc(var(--half)+2px)] z-40 flex w-max -translate-x-1/2 items-center gap-0.5 whitespace-nowrap lg:top-0 lg:left-[calc(var(--half)+4px)] lg:translate-x-0 lg:-translate-y-1/2 lg:gap-1.5"
        style={halfVar}
      >
        <BatteryMark battery={player.battery} className="h-2.5 w-4 shrink-0 lg:h-4 lg:w-6" />
        <BatteryCount playerId={player.playerId} battery={player.battery} className="text-plain-xs lg:text-plain-base" />
        <span className="hidden lg:inline-flex">
          <BatteryGauge battery={player.battery} cellClass="h-3 w-1.5" />
        </span>
      </span>
      {/* 공격 단어: 모바일은 캐릭터 위(half+2), 데스크톱은 캐릭터 아래(half+3) */}
      <span
        data-seat-part="word"
        className="absolute bottom-[calc(var(--half)+2px)] z-40 w-max -translate-x-1/2 whitespace-nowrap lg:top-[calc(var(--half)+3px)] lg:bottom-auto"
        style={halfVar}
      >
        {alive && player.attackWord ? (
          <span
            data-testid="battery-attack-word"
            data-target={player.playerId}
            className={`block px-1.5 text-center text-plain-sm lg:px-3 lg:py-1 lg:text-plain-2xl ${wordCardClass(match !== null)}`}
          >
            <MatchedWord word={player.attackWord} match={match} />
          </span>
        ) : (
          <span className="block font-hand text-sm leading-5 text-muted lg:text-2xl">{player.left ? "나갔어요" : "방전"}</span>
        )}
      </span>
      <span className="absolute z-50 h-0 w-0" style={{ left: half - 4, top: -half }}>
        <FloatDelta delta={fx.delta} playKey={fx.deltaKey} className="-top-1 left-0" />
      </span>
    </div>
  );
}

/** 내 좌석 라벨: 왼쪽에 이름, 오른쪽에 배터리 마크 + 칸 숫자 + 게이지 */
export function MySeatLabel({ player, name, point, actorSize, fx }: { player: BatteryPlayer; name: string; point: Point; actorSize: number; fx: DeltaFx }) {
  const alive = isAlive(player);
  const half = actorSize / 2;
  return (
    <div {...seatAttrs(player)} data-seat="me" className={`absolute h-0 w-0 ${alive ? "" : "opacity-60 grayscale"}`} style={at(point)}>
      <span className="absolute z-40 w-max max-w-24 -translate-y-1/2 text-right lg:max-w-48" style={{ right: half + 6 }}>
        <PlayerName name={name} isMe className="text-xs leading-tight lg:text-lg" />
      </span>
      <span className="absolute z-40 w-max flex -translate-y-1/2 items-center gap-1 whitespace-nowrap lg:gap-2" style={{ left: half + 6 }}>
        <BatteryMark battery={player.battery} className="h-3 w-5 shrink-0 lg:h-5 lg:w-8" />
        <BatteryCount playerId={player.playerId} battery={player.battery} className="text-plain-sm lg:text-plain-xl" />
        <BatteryGauge battery={player.battery} cellClass="h-2.5 w-1.5 lg:h-5 lg:w-3" />
      </span>
      <span className="absolute z-50 h-0 w-0" style={{ left: half + 6, top: -half - 4 }}>
        <FloatDelta delta={fx.delta} playKey={fx.deltaKey} className="-top-1 left-0" />
      </span>
    </div>
  );
}

/** 공용 바닥 배터리 2칸(배터리 z-10 + 단어 라벨 z-40). 새 배터리는 툭 떨어져 안착한다 */
export function FloorSlots({
  slots,
  points,
  matchOf,
}: {
  slots: readonly FloorSlot[];
  points: readonly Point[];
  matchOf: (word: string | null) => WordMatch | null;
}) {
  return (
    <>
      {slots.map((slot, i) => (
        <FloorSlotView key={slot.slotId} slot={slot} point={points[i] ?? points[0]} match={matchOf(slot.word)} />
      ))}
    </>
  );
}

function FloorSlotView({ slot, point, match }: { slot: FloorSlot; point: Point; match: WordMatch | null }) {
  const reduced = useReducedMotion() ?? false;
  const kind = slot.word === null ? "empty" : (slot.kind ?? "normal");
  return (
    <div className="absolute h-0 w-0" style={at(point)}>
      <div
        data-testid="battery-floor-slot"
        data-slot={slot.slotId}
        data-spawn-id={slot.spawnId}
        data-kind={kind}
        data-fx-slot={slot.slotId}
        className="absolute z-10 h-9 w-12 -translate-x-1/2 -translate-y-1/2 lg:h-16 lg:w-20"
      >
        {slot.word === null ? (
          <div className="flex h-full items-center justify-center rounded-full border-2 border-dashed border-border text-xs text-muted lg:text-base">
            <span aria-hidden>…</span>
            <span className="sr-only">새 배터리가 곧 떨어져요</span>
          </div>
        ) : (
          <motion.div
            key={slot.spawnId}
            initial={reduced ? { opacity: 0 } : { y: -28, opacity: 0, rotate: kind === "fast" ? -6 : 4 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={reduced ? { duration: 0.15 } : { type: "spring", stiffness: 520, damping: 13, mass: 0.8 }}
            className="relative flex h-full items-center justify-center"
          >
            <FloorBattery fast={kind === "fast"} />
            {kind === "fast" && <SparkMark className="absolute -top-2 -right-1 h-4 w-4 lg:-top-3 lg:h-7 lg:w-7" />}
            <span className="sr-only">{kind === "fast" ? "급속 배터리" : "배터리"}</span>
          </motion.div>
        )}
      </div>
      {slot.word !== null && (
        <span className="absolute top-4 z-40 w-max -translate-x-1/2 whitespace-nowrap lg:top-9">
          <span className={`flex items-center gap-1 px-1.5 lg:gap-2 lg:px-3 lg:py-1 ${wordCardClass(match !== null, kind === "fast")}`}>
            <span className="font-sans text-plain-xs font-bold tabular-nums lg:text-plain-lg">{kind === "fast" ? "+2" : "+1"}</span>
            <span data-testid="battery-floor-word" data-slot={slot.slotId} className="text-plain-sm lg:text-plain-2xl">
              <MatchedWord word={slot.word} match={match} />
            </span>
          </span>
        </span>
      )}
    </div>
  );
}

/** 바닥에 놓인 손그림 배터리(가득 찬 모양). 급속은 노란 몸통 */
export function FloorBattery({ fast, className = "h-full w-full" }: { fast: boolean; className?: string }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 48 30" className={className}>
      <path
        d="M3.4 5.2c11.6-1 26-.9 37.2.1 1 6.5.8 13.5-.2 19.8-12 .8-25.3 1-37 0-1-6.5-1-13.3 0-19.9Z"
        fill={fast ? "var(--color-accent)" : "var(--color-surface)"}
        stroke="var(--color-fg)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M41.6 11c1.7.1 2.6.2 3.3.5.3 2.5.3 5 0 7.3-.8.3-1.8.3-3.3.5" fill="none" stroke="var(--color-fg)" strokeWidth="2" strokeLinecap="round" />
      {!fast && <rect x="7" y="9" width="29" height="12" rx="1.5" fill="var(--color-accent)" opacity="0.9" />}
    </svg>
  );
}
