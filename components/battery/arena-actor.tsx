"use client";

/**
 * 아레나 캐릭터 1명. 바깥 motion.div 는 픽셀 x·y 만 translate3d 로 옮기고(top/left/width 애니메이션 없음),
 * 안쪽은 상태별 몸짓(종종걸음 기울기·통통, 돌진 늘어남, 히트스톱 찌그러짐, 넉백 흔들림, 둥실)만 transform 으로.
 * - 운반(carrying) 중에는 배터리를 품에 안고 돌아온다.
 * - 1~2칸 저전력은 빨간 점멸 테두리, 0칸은 눈 감고 Zz(poweroff).
 * - 동작 줄이기: 이동은 짧은 트윈, 반복·흔들림·찌그러짐 없음.
 */
import { motion, useReducedMotion, type TargetAndTransition, type Transition } from "motion/react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { BUMP_MS, CARRY_MS, DASH_MS, HITSTOP_MS, RETURN_MS, type ActorMode } from "@/lib/battery/actor";
import type { Point } from "@/lib/battery/arena";
import type { BatteryPlayer } from "@/lib/battery/engine";
import { batteryCharacterState, powerLevel } from "@/lib/battery/view";
import { characterById } from "@/lib/characters";
import { FloorBattery } from "./arena-labels";
import { SleepyCharacter } from "./parts";
import { usePulse } from "./use-pulse";

const HIT_SHOW_MS = 700;

const px = (v: string | number | undefined): string => (typeof v === "number" ? `${v}px` : (v ?? "0px"));

/** 이동 트랜지션(상태별). 동작 줄이기면 짧은 트윈 */
const moveTransition = (mode: ActorMode, reduced: boolean): Transition => {
  if (reduced) return { duration: 0.12, ease: "linear" };
  switch (mode) {
    case "approaching":
      return { type: "spring", stiffness: 300, damping: 26, mass: 0.7 };
    case "dashing":
      return { duration: DASH_MS / 1000, ease: "easeIn" };
    case "bumping":
      return { duration: 0 };
    case "carrying":
      return { duration: CARRY_MS / 1000, ease: "easeOut" };
    case "returning":
      return { duration: RETURN_MS / 1000, ease: "easeOut" };
    default:
      return { type: "spring", stiffness: 360, damping: 28 };
  }
};

/** 안쪽 몸짓(상태별) */
const bodyMotion = (mode: ActorMode, facing: 1 | -1, knock: Point, low: boolean, reduced: boolean): { animate: TargetAndTransition; transition: Transition } => {
  const rest = { x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1 };
  if (reduced) return { animate: rest, transition: { duration: 0.12 } };
  switch (mode) {
    case "approaching":
    case "returning":
    case "carrying":
      // 종종걸음: 좌우로 기울며 통통
      return {
        animate: { ...rest, rotate: [-7 * facing, 7 * facing, -7 * facing], y: [0, -3, 0] },
        transition: { duration: 0.26, repeat: Infinity, ease: "easeInOut" },
      };
    case "dashing":
      return { animate: { ...rest, rotate: 12 * facing, scaleX: 1.15, scaleY: 0.88 }, transition: { duration: DASH_MS / 1000, ease: "easeIn" } };
    case "bumping":
      // 히트스톱 동안 멈춘 채 찌그러졌다가 튕긴다
      return {
        animate: { ...rest, scaleX: [1.3, 1.3, 0.92, 1], scaleY: [0.75, 0.75, 1.08, 1], rotate: [-8 * facing, -8 * facing, 0, 0] },
        transition: { duration: (HITSTOP_MS + BUMP_MS) / 1000, times: [0, HITSTOP_MS / (HITSTOP_MS + BUMP_MS), 0.85, 1] },
      };
    case "knocked":
      return {
        animate: {
          x: [0, knock.x, -knock.x * 0.4, knock.x * 0.2, 0],
          y: [0, knock.y, -knock.y * 0.4, knock.y * 0.2, 0],
          rotate: [0, -6, 4, -2, 0],
          scaleX: [1, 1.18, 0.94, 1.02, 1],
          scaleY: [1, 0.8, 1.06, 0.98, 1],
        },
        transition: { duration: 0.32, ease: "easeOut" },
      };
    case "poweroff":
      return { animate: rest, transition: { duration: 0.2 } };
    default:
      // 둥실(저전력이면 힘없이 축 처져 흔들)
      return low
        ? { animate: { ...rest, rotate: [-3, 3, -3], y: [0, 1.5, 0] }, transition: { duration: 1.6, repeat: Infinity, ease: "easeInOut" } }
        : { animate: { ...rest, y: [0, -2.5, 0] }, transition: { duration: 2.4, repeat: Infinity, ease: "easeInOut" } };
  }
};

export function ArenaActor({
  player,
  isMe,
  mode,
  pos,
  pixel,
  size,
  facing,
  knock,
  hits,
  winner,
  keystrokes,
  carrying,
  visible,
}: {
  player: BatteryPlayer;
  isMe: boolean;
  mode: ActorMode;
  /** 정규화 좌표(데이터 속성용) */
  pos: Point;
  /** 픽셀 중심 좌표 */
  pixel: Point;
  size: number;
  facing: 1 | -1;
  /** 넉백 방향·거리(px) */
  knock: Point;
  hits: number;
  winner: boolean;
  keystrokes: number;
  /** 품에 안은 배터리(급속이면 fast) */
  carrying: "normal" | "fast" | null;
  /** 무대 크기를 재기 전에는 숨긴다 */
  visible: boolean;
}) {
  const reduced = useReducedMotion() ?? false;
  const hit = usePulse(hits, HIT_SHOW_MS);
  const level = powerLevel(player.battery);
  const body = bodyMotion(mode, facing, knock, level === "low", reduced);
  const asleep = mode === "poweroff" || level === "drained";
  const state = mode === "approaching" || mode === "dashing" ? "typing" : batteryCharacterState({ battery: player.battery, winner, hit });
  return (
    <motion.div
      data-testid="battery-actor"
      data-player={player.playerId}
      data-state={mode}
      data-x={Math.round(pos.x * 10) / 10}
      data-y={Math.round(pos.y * 10) / 10}
      data-low-power={level === "low" ? "true" : undefined}
      aria-hidden
      className={`pointer-events-none absolute top-0 left-0 will-change-transform ${isMe ? "z-30" : "z-20"} ${visible ? "" : "invisible"}`}
      style={{ width: size, height: size }}
      initial={false}
      animate={{ x: pixel.x - size / 2, y: pixel.y - size / 2 }}
      transition={moveTransition(mode, reduced)}
      transformTemplate={({ x, y }) => `translate3d(${px(x)}, ${px(y)}, 0)`}
    >
      <motion.div className={`relative h-full w-full ${asleep ? "opacity-70 grayscale" : ""}`} initial={false} animate={body.animate} transition={body.transition}>
        {level === "low" && !asleep && (
          <span aria-hidden className="absolute -inset-1 rounded-full border-2 border-danger motion-safe:animate-pulse" />
        )}
        {asleep ? (
          <SleepyCharacter character={player.character} className="h-full w-full" />
        ) : (
          <KeycapCharacter
            state={state}
            character={player.character}
            hits={hits}
            keystrokes={keystrokes}
            name={characterById(player.character).label}
            className="h-full w-full"
          />
        )}
        {carrying && (
          <span className="absolute -bottom-1 left-1/2 block h-[38%] w-[62%] -translate-x-1/2 -rotate-6">
            <FloorBattery fast={carrying === "fast"} />
          </span>
        )}
      </motion.div>
    </motion.div>
  );
}
