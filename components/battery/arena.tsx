"use client";

/**
 * 배터리 쟁탈전 아레나(게임 무대). 손그림 종이 패널 위 원형 바닥 링, 좌석·바닥 배터리, 움직이는 캐릭터, 고정 라벨, 효과.
 * - 크기는 ResizeObserver 로 재고(W, H), 정규화 좌표(lib/battery/arena.ts)를 픽셀로 바꿔 캐릭터만 translate3d 로 옮긴다.
 * - 나는 언제나 하단 가운데, 상대는 위쪽 줄. 목표를 정하면 내 좌석 → 목표 점선 조준선.
 * - 층(z-index): 바닥 0 < 배터리 10 < 캐릭터 20(상대)·30(나) < 고정 단어 라벨 40 < 스파크·피드백 50.
 * - 무대 전체를 흔들지 않는다(라벨·입력창 보호). 효과는 해당 캐릭터·자리에만.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Fragment, useRef, type ReactNode } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import type { Actor } from "@/lib/battery/actor";
import { IDLE_ACTOR, actorPlacement } from "@/lib/battery/actor";
import {
  arenaLayout,
  facingOf,
  knockbackPx,
  lerpPoint,
  pointOfTarget,
  seatPoint,
  toPixels,
  viewportFor,
  type ArenaLayout,
  type Point,
  type SeatMap,
  type Size,
} from "@/lib/battery/arena";
import type { BatteryGame, BatteryPlayer } from "@/lib/battery/engine";
import { resolveAim } from "@/lib/battery/clash";
import { batteryMapOf } from "@/lib/battery/maps";
import type { WordMatch } from "@/lib/battery/match";
import { ArenaActor } from "./arena-actor";
import { FloorSlots, MySeatLabel, NO_DELTA, OpponentSeatLabel } from "./arena-labels";
import { SparkMark } from "./parts";
import { useElementSize, type ArenaFx, type ArenaState } from "./use-arena";

/** 재기 전(서버 렌더) 가정 크기: 모바일 무대 */
const FALLBACK_SIZE: Size = { width: 366, height: 244 };
const KNOCK_PX = { mobile: 7, desktop: 12 } as const;

export function Arena({
  game,
  meId,
  me,
  opponents,
  names,
  arena,
  matchOf,
  keystrokes,
  notice,
}: {
  game: BatteryGame;
  meId: string;
  /** 나(관전이면 null) */
  me: BatteryPlayer | null;
  /** 상대(좌석 순서) */
  opponents: readonly BatteryPlayer[];
  names: ReadonlyMap<string, string>;
  arena: ArenaState;
  matchOf: (word: string | null) => WordMatch | null;
  keystrokes: number;
  /** 내 좌석 자리 안내(관전 등) */
  notice?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const measured = useElementSize(ref);
  const size = measured ?? FALLBACK_SIZE;
  const viewport = viewportFor(size.width);
  const layout = arenaLayout(opponents.length, viewport);
  const seats: SeatMap = { me: me ? meId : null, opponents: opponents.map((p) => p.playerId) };
  const everyone = me ? [...opponents, me] : [...opponents];

  /** 사람 → 지금 있어야 할 정규화 위치와 바라보는 방향 */
  const placeOf = (playerId: string, actor: Actor): { pos: Point; facing: 1 | -1 } => {
    const home = seatPoint(layout, seats, playerId) ?? layout.me;
    const placement = actorPlacement(actor);
    const target = pointOfTarget(layout, seats, placement.target);
    if (!target) return { pos: home, facing: 1 };
    // 공격 돌진·부딪힘: 동시 맞공격이면 가운데 충돌 지점, 이동 중 상대면 그 순간의 상대 위치 앞
    if ((actor.mode === "dashing" || actor.mode === "bumping") && actor.aim && placement.target?.kind === "attack") {
      const recoil = actor.mode === "bumping" && actor.aim.kind === "clash";
      const { stop } = resolveAim(layout, seats, playerId, actor.aim, recoil, placement.target.targetId);
      return { pos: stop, facing: facingOf(home, target) };
    }
    return { pos: lerpPoint(home, target, placement.t), facing: facingOf(home, target) };
  };

  const aimTo = me ? pointOfTarget(layout, seats, arena.aim) : null;
  const lastHit = new Map<string, string | null>();
  for (const f of arena.fx) if (f.kind === "hit") lastHit.set(f.victimId, f.attackerId);

  return (
    <SketchPanel
      as="div"
      ref={ref}
      data-testid="battery-arena"
      data-viewport={viewport}
      data-map={batteryMapOf(game.mapId).id}
      aria-label="경기장"
      className="relative h-[244px] w-full shrink-0 lg:h-[clamp(380px,63dvh,600px)]"
    >
      <ArenaMap mapId={game.mapId} />
      <ArenaFloor size={size} layout={layout} hasMe={me !== null} aimFrom={me ? layout.me : null} aimTo={aimTo} />
      <FloorSlots slots={game.slots} points={layout.slots} matchOf={matchOf} />

      {everyone.map((p) => {
        const actor = arena.actors[p.playerId] ?? IDLE_ACTOR;
        const { pos, facing } = placeOf(p.playerId, actor);
        const attacker = lastHit.get(p.playerId);
        const from = attacker ? placeOf(attacker, arena.actors[attacker] ?? IDLE_ACTOR).pos : null;
        const home = seatPoint(layout, seats, p.playerId) ?? layout.me;
        const carried = actor.mode === "carrying" && actor.target?.kind === "floor" ? (game.slots[actor.target.slotId].kind ?? "normal") : null;
        return (
          <ArenaActor
            key={p.playerId}
            player={p}
            isMe={p.playerId === meId}
            mode={actor.mode}
            pos={pos}
            pixel={toPixels(pos, size)}
            size={layout.actorSize}
            facing={facing}
            knock={from ? knockbackPx(home, from, size, KNOCK_PX[viewport]) : { x: KNOCK_PX[viewport], y: 0 }}
            hits={arena.hits[p.playerId] ?? 0}
            winner={game.winnerId === p.playerId}
            keystrokes={p.playerId === meId ? keystrokes : 0}
            carrying={carried === "fast" ? "fast" : carried ? "normal" : null}
            visible={measured !== null}
          />
        );
      })}

      {opponents.map((p, i) => (
        <OpponentSeatLabel
          key={p.playerId}
          player={p}
          name={names.get(p.playerId) ?? p.nickname}
          point={layout.opponents[i]}
          actorSize={layout.actorSize}
          match={matchOf(p.attackWord)}
          fx={arena.deltas[p.playerId] ?? NO_DELTA}
        />
      ))}
      {me ? (
        <MySeatLabel player={me} name={names.get(meId) ?? me.nickname} point={layout.me} actorSize={layout.actorSize} fx={arena.deltas[meId] ?? NO_DELTA} />
      ) : null}
      {notice && (
        <div className="absolute inset-x-2 bottom-2 z-40 flex justify-center" role="status">
          {notice}
        </div>
      )}

      <FxLayer arena={arena} layout={layout} seats={seats} size={size} />
    </SketchPanel>
  );
}

/** 배경(z-0 아래): 판의 맵 이미지. 패널 모서리 둥글기에 맞춰 자르고, 이미지가 오기 전에는 맵의 바탕색 */
function ArenaMap({ mapId }: { mapId: BatteryGame["mapId"] | undefined }) {
  const map = batteryMapOf(mapId);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-[1] overflow-hidden rounded-[inherit]"
      style={{ backgroundColor: map.fallbackBg }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- 정적 public 이미지, 장식용 배경 */}
      <img
        src={map.imageSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        data-testid="battery-map"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
      />
    </div>
  );
}

/** 바닥(z-0): 좌석 그림자, 캐릭터 → 목표 점선 조준선 */
function ArenaFloor({
  size,
  layout,
  hasMe,
  aimFrom,
  aimTo,
}: {
  size: Size;
  layout: ArenaLayout;
  hasMe: boolean;
  aimFrom: Point | null;
  aimTo: Point | null;
}) {
  const { width: w, height: h } = size;
  const P = (p: Point) => toPixels(p, size);
  const seatsPx = [...layout.opponents, ...(hasMe ? [layout.me] : [])].map(P);
  const r = layout.actorSize / 2;
  const a = aimFrom && aimTo ? { from: P(aimFrom), to: P(aimTo) } : null;
  return (
    <svg aria-hidden focusable="false" className="pointer-events-none absolute inset-0 z-0 h-full w-full" viewBox={`0 0 ${w} ${h}`}>
      {seatsPx.map((p, i) => (
        <ellipse key={i} cx={p.x} cy={p.y + r * 0.85} rx={r * 0.85} ry={r * 0.28} fill="var(--color-border)" opacity="0.45" />
      ))}
      {a && (
        <line
          data-testid="battery-aim"
          x1={a.from.x}
          y1={a.from.y}
          x2={a.to.x}
          y2={a.to.y}
          stroke="var(--color-fg)"
          strokeWidth="1.6"
          strokeDasharray="4 5"
          strokeLinecap="round"
          opacity="0.55"
        />
      )}
    </svg>
  );
}

/** 효과(z-50): 공격 임팩트 충격파 링 + 스파크 + "-1", 줍기 스파크 + "+1/+2" */
function FxLayer({ arena, layout, seats, size }: { arena: ArenaState; layout: ArenaLayout; seats: SeatMap; size: Size }) {
  const reduced = useReducedMotion() ?? false;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-50">
      <AnimatePresence>
        {arena.fx.map((f) => {
          const spots = fxSpots(f, layout, seats);
          return (
            <Fragment key={f.key}>
              {spots.map((s, i) => (
                <FxItem key={i} kind={s.kind} p={toPixels(s.point, size)} label={s.label} reduced={reduced} offset={s.offset} />
              ))}
            </Fragment>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

type FxSpot = { kind: "hit" | "pickup"; point: Point; label: string; offset: number };

/** 효과 위치: 일반 공격은 상대 좌석, 이동 중 상대는 그 위치, 동시 맞공격은 가운데 충격파 + 양쪽 -1 */
function fxSpots(f: ArenaFx, layout: ArenaLayout, seats: SeatMap): FxSpot[] {
  if (f.kind === "pickup") return [{ kind: "pickup", point: layout.slots[f.slotId], label: `+${f.delta}`, offset: 0 }];
  if (f.kind === "clash") {
    const ra = resolveAim(layout, seats, f.a, f.aim, false, f.b);
    const aHome = seatPoint(layout, seats, f.a) ?? layout.me;
    const bHome = seatPoint(layout, seats, f.b) ?? layout.me;
    return [
      { kind: "hit", point: ra.impact, label: "", offset: 0 },
      { kind: "hit", point: lerpPoint(ra.impact, aHome, 0.45), label: "-1", offset: 0 },
      { kind: "hit", point: lerpPoint(ra.impact, bHome, 0.45), label: "-1", offset: 0 },
    ];
  }
  const victimSeat = seatPoint(layout, seats, f.victimId);
  if (!victimSeat) return [];
  if (f.aim.kind === "moving" && f.attackerId) {
    return [{ kind: "hit", point: resolveAim(layout, seats, f.attackerId, f.aim, false, f.victimId).impact, label: "-1", offset: 0 }];
  }
  return [{ kind: "hit", point: victimSeat, label: "-1", offset: 0 }];
}

function FxItem({ kind, p, label, reduced }: { kind: "hit" | "pickup"; p: Point; label: string; reduced: boolean; offset: number }) {
  const f = { kind };
  return (
            <motion.div
              data-fx={kind}
              className="absolute top-0 left-0"
              style={{ transform: `translate3d(${p.x}px, ${p.y}px, 0)` }}
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
            >
              {!reduced && (
                <motion.span
                  className={`absolute -top-6 -left-6 block h-12 w-12 rounded-full border-2 lg:-top-10 lg:-left-10 lg:h-20 lg:w-20 ${f.kind === "hit" ? "border-danger" : "border-accent"}`}
                  initial={{ scale: 0.3, opacity: 0.9 }}
                  animate={{ scale: 1.6, opacity: 0 }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                />
              )}
              {!reduced &&
                [0, 1, 2, 3, 4].map((i) => {
                  const angle = (i / 5) * Math.PI * 2 + 0.4;
                  return (
                    <motion.span
                      key={i}
                      className="absolute -top-2 -left-2 block lg:-top-3 lg:-left-3"
                      initial={{ x: 0, y: 0, scale: 0.6, opacity: 1 }}
                      animate={{ x: Math.cos(angle) * 26, y: Math.sin(angle) * 22, scale: 0.9, opacity: 0 }}
                      transition={{ duration: 0.42, ease: "easeOut" }}
                    >
                      <SparkMark className="h-4 w-4 lg:h-6 lg:w-6" />
                    </motion.span>
                  );
                })}
              <motion.span
                className={`absolute -top-9 left-2 font-hand text-2xl font-bold lg:-top-14 lg:text-4xl ${f.kind === "hit" ? "text-danger" : "text-fg"}`}
                initial={{ y: 4, opacity: 0 }}
                animate={reduced ? { opacity: [0, 1, 1] } : { y: [4, -8, -14], opacity: [0, 1, 1] }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              >
                {label}
              </motion.span>
            </motion.div>
  );
}
