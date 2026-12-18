"use client";

/**
 * 플레이어 카드: 상대 카드(캐릭터·칸 숫자·게이지·공격 단어)와 내 배터리 줄.
 * - 공격받으면 그 카드만 찌릿 흔들린다(입력창은 절대 흔들지 않는다). 동작 줄이기면 흔들지 않는다.
 * - 1~2칸 저전력: 배터리 마크 빨간 점멸 + 캐릭터 힘없이 흔들(data-low-power).
 * - 0칸 방전: 카드가 어둡고 채도가 빠지며 캐릭터가 눈 감고 잠든다(data-drained, 관전).
 */
import { motion, useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { isAlive, type BatteryPlayer } from "@/lib/battery/engine";
import type { WordMatch } from "@/lib/battery/match";
import { batteryCharacterState, powerLevel } from "@/lib/battery/view";
import { characterById } from "@/lib/characters";
import { BatteryCount, BatteryGauge, BatteryMark, FloatDelta, MatchedWord, SleepyCharacter, wordCardClass } from "./parts";
import { usePulse } from "./use-pulse";

const HIT_SHOW_MS = 700;
const SHAKE = { x: [0, -7, 6, -4, 3, -1, 0], rotate: [0, -1.5, 1.2, -0.6, 0] };

export interface CardFx {
  /** 공격받은 횟수(늘면 흔들기) */
  hits: number;
  /** 마지막 칸 변화량과 재생 키 */
  delta: number;
  deltaKey: number;
}

export const NO_FX: CardFx = { hits: 0, delta: 0, deltaKey: 0 };

/** hits 가 늘 때마다 scope 를 한 번 흔든다 */
function useShake<T extends Element>(hits: number) {
  const [scope, animate] = useAnimate<T>();
  const reduced = useReducedMotion() ?? false;
  const seen = useRef(hits);
  useEffect(() => {
    if (hits <= seen.current) return;
    seen.current = hits;
    if (!reduced && scope.current) void animate(scope.current, SHAKE, { duration: 0.38, ease: "easeOut" });
  }, [hits, reduced, animate, scope]);
  return scope;
}

/** 캐릭터 그림: 방전이면 잠든 그림, 저전력이면 힘없이 살짝 흔들 */
function CardCharacter({ player, winner, hits, className }: { player: BatteryPlayer; winner: boolean; hits: number; className: string }) {
  const reduced = useReducedMotion() ?? false;
  const hit = usePulse(hits, HIT_SHOW_MS);
  const level = powerLevel(player.battery);
  if (level === "drained") return <SleepyCharacter character={player.character} className={className} />;
  const droop = level === "low" && !reduced;
  return (
    <motion.div
      className={className}
      animate={droop ? { rotate: [-3, 3, -3], y: [0, 1.5, 0] } : { rotate: 0, y: 0 }}
      transition={droop ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
    >
      <KeycapCharacter
        state={batteryCharacterState({ battery: player.battery, winner, hit })}
        character={player.character}
        hits={hits}
        name={characterById(player.character).label}
      />
    </motion.div>
  );
}

const stateAttrs = (player: BatteryPlayer) => {
  const level = powerLevel(player.battery);
  return {
    "data-fx-card": player.playerId,
    "data-low-power": level === "low" ? "true" : undefined,
    "data-drained": level === "drained" ? "true" : undefined,
  };
};

export function OpponentCard({
  player,
  name,
  match,
  winner,
  fx,
}: {
  player: BatteryPlayer;
  name: string;
  match: WordMatch | null;
  winner: boolean;
  fx: CardFx;
}) {
  const scope = useShake<HTMLLIElement>(fx.hits);
  const alive = isAlive(player);
  return (
    <li
      ref={scope}
      {...stateAttrs(player)}
      className={`relative flex min-w-0 flex-col gap-0.5 rounded-lg border-2 border-border bg-surface p-1 lg:gap-2 lg:p-3 ${alive ? "" : "opacity-60 grayscale"}`}
    >
      <div className="flex min-w-0 items-center gap-1 lg:flex-col lg:gap-1">
        <CardCharacter player={player} winner={winner} hits={fx.hits} className="w-5 shrink-0 lg:w-24" />
        <PlayerName name={name} isMe={false} className="text-xs leading-tight lg:text-lg" />
      </div>
      <div className="flex min-w-0 items-center gap-1 lg:justify-center lg:gap-2">
        <BatteryMark battery={player.battery} className="h-2.5 w-4 shrink-0 lg:h-4 lg:w-6" />
        <BatteryCount playerId={player.playerId} battery={player.battery} className="shrink-0 text-plain-xs lg:text-plain-base" />
        <BatteryGauge battery={player.battery} className="min-w-0 flex-1 lg:flex-none" cellClass="h-1.5 flex-1 lg:h-3 lg:w-2.5 lg:flex-none" />
      </div>
      {alive && player.attackWord ? (
        <span
          data-testid="battery-attack-word"
          data-target={player.playerId}
          className={`truncate px-1 text-center text-plain-sm lg:py-1.5 lg:text-plain-2xl ${wordCardClass(match !== null)}`}
        >
          <MatchedWord word={player.attackWord} match={match} />
        </span>
      ) : (
        <span className="text-center font-hand text-sm leading-6 text-muted lg:py-1.5 lg:text-2xl">{player.left ? "나갔어요" : "방전"}</span>
      )}
      <FloatDelta delta={fx.delta} playKey={fx.deltaKey} className="top-0 right-1 lg:top-2 lg:right-3" />
    </li>
  );
}

/** 내 배터리 한 줄(모바일 ~28px). 데스크톱은 같은 내용을 크게 */
export function MyBar({ player, name, winner, fx, children }: { player: BatteryPlayer; name: string; winner: boolean; fx: CardFx; children?: ReactNode }) {
  const scope = useShake<HTMLDivElement>(fx.hits);
  const alive = isAlive(player);
  return (
    <div
      ref={scope}
      {...stateAttrs(player)}
      className={`relative flex h-8 min-w-0 items-center gap-1.5 rounded-lg border-2 border-fg bg-surface px-1.5 lg:h-auto lg:gap-4 lg:px-4 lg:py-2 ${alive ? "" : "opacity-60 grayscale"}`}
    >
      <CardCharacter player={player} winner={winner} hits={fx.hits} className="w-5 shrink-0 lg:w-14" />
      <PlayerName name={name} isMe className="max-w-[30%] text-xs lg:max-w-none lg:text-lg" />
      <BatteryGauge battery={player.battery} className="ml-auto" cellClass="h-3 w-2 lg:h-5 lg:w-3.5" />
      <BatteryMark battery={player.battery} className="h-3 w-5 shrink-0 lg:h-5 lg:w-8" />
      <BatteryCount playerId={player.playerId} battery={player.battery} className="text-plain-sm lg:text-plain-xl" />
      {children}
      <FloatDelta delta={fx.delta} playKey={fx.deltaKey} className="-top-4 right-2 lg:-top-6" />
    </div>
  );
}
