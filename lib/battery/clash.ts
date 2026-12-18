/**
 * 동시 맞공격(clash)·이동 중인 상대 공격(moving)의 도착 지점 계산(순수, 연출 전용).
 *
 * - seat: 상대가 제자리 → 기존처럼 상대 좌석 앞(IMPACT_T.attack)에서 친다.
 * - moving: 상대가 바닥 배터리를 먹으러 나가 있거나 다른 곳으로 이동 중 → 공격이 시작된 순간의 상대 위치를 노린다.
 * - clash: 둘이 서로 거의 동시에(CLASH_WINDOW_MS 안) 상대를 쳤다 → 두 사람(의 그 순간 위치) 사이 가운데에서 정면으로 부딪힌다.
 * 좌표는 아레나 정규화 좌표이고, 화면 배치(모바일/데스크톱)에 맞춰 arena.tsx 가 resolveAim 으로 푼다.
 */
import { IDLE_ACTOR, actorPlacement, type Actor, type Actors } from "./actor";
import { IMPACT_T, lerpPoint, pointOfTarget, seatPoint, type ArenaLayout, type Point, type SeatMap } from "./arena";
import type { ActionRecord } from "./engine";
import type { IntentTarget } from "./intent";

/** 두 공격이 이 시간(호스트 시계) 안에 서로를 향하면 동시 맞공격 */
export const CLASH_WINDOW_MS = 550;
/** 부딪힌 뒤 각자 자기 좌석 쪽으로 물러나는 비율(부딪힌 지점 → 자기 위치) */
export const CLASH_RECOIL = 0.3;
/** 이보다 자리를 덜 벗어났으면 제자리로 본다 */
const AWAY_T = 0.02;

/** 어떤 사람의 그 순간 모습: 향하던 목표와 진행 비율, 공격 중이면 그 공격의 도착 지점 */
export interface PoseSnapshot {
  readonly playerId: string;
  readonly target: IntentTarget | null;
  readonly t: number;
  readonly aim: AttackAim | null;
}

export type AttackAim =
  | { readonly kind: "seat" }
  | { readonly kind: "moving"; readonly victim: PoseSnapshot }
  | { readonly kind: "clash"; readonly self: PoseSnapshot; readonly other: PoseSnapshot };

export const SEAT_AIM: AttackAim = { kind: "seat" };

/** 캐릭터의 지금 모습을 기록 */
export const poseOf = (playerId: string, actor: Actor | undefined): PoseSnapshot => {
  const a = actor ?? IDLE_ACTOR;
  const placement = actorPlacement(a);
  const striking = (a.mode === "dashing" || a.mode === "bumping") && a.aim !== null && a.target?.kind === "attack";
  return { playerId, target: placement.target, t: placement.t, aim: striking ? a.aim : null };
};

/**
 * 맞공격 기준 위치: 서로를 향해 다가가거나(approaching) 이미 서로를 치러 돌진했으면(좌석 쪽을 향해 되돌아올 참) 자기 좌석에서
 * 출발한 것으로 본다. 바닥 배터리 쪽에 나가 있었다면 그 위치를 쓴다.
 */
const clashPose = (playerId: string, partnerId: string, actor: Actor | undefined): PoseSnapshot => {
  const pose = poseOf(playerId, actor);
  const towardPartner = pose.target?.kind === "attack" && pose.target.targetId === partnerId;
  if (towardPartner) return { playerId, target: null, t: 0, aim: null };
  if (pose.aim !== null) return { playerId, target: null, t: 0, aim: null };
  return pose;
};

const isAway = (pose: PoseSnapshot): boolean => pose.aim !== null || (pose.target !== null && pose.t > AWAY_T);

const isMutual = (x: ActionRecord, y: ActionRecord): boolean =>
  x.kind === "attack" &&
  y.kind === "attack" &&
  x.actorId !== null &&
  x.targetId !== null &&
  y.actorId === x.targetId &&
  y.targetId === x.actorId &&
  Math.abs(y.at - x.at) <= CLASH_WINDOW_MS;

/** action 과 서로 맞친 상대 공격(창 안). 없으면 null */
export const findMutualAttack = (recent: readonly ActionRecord[], action: ActionRecord): ActionRecord | null =>
  recent.find((o) => o.seq !== action.seq && isMutual(action, o)) ?? null;

/**
 * 공격자 attackerId 가 victimId 를 칠 때의 도착 지점 종류.
 * action 이 있으면(방장 확정) 서로 맞친 공격인지 먼저 보고, 아니면 상대가 자리를 비웠는지 본다.
 */
export const attackAimFor = ({
  attackerId,
  victimId,
  actors,
  recent,
  action,
}: {
  attackerId: string;
  victimId: string;
  actors: Actors;
  recent: readonly ActionRecord[];
  action: ActionRecord | null;
}): AttackAim => {
  if (action && findMutualAttack(recent, action)) {
    return {
      kind: "clash",
      self: clashPose(attackerId, victimId, actors[attackerId]),
      other: clashPose(victimId, attackerId, actors[victimId]),
    };
  }
  const victim = poseOf(victimId, actors[victimId]);
  // 상대가 나를 치러 다가오거나 돌진 중이면 곧 가운데에서 만날 수 있으니 일단 서로 향하는 자리(좌석 기준)로 간다
  if (victim.target?.kind === "attack" && victim.target.targetId === attackerId && victim.aim === null) return SEAT_AIM;
  return isAway(victim) ? { kind: "moving", victim } : SEAT_AIM;
};

const homeOf = (layout: ArenaLayout, seats: SeatMap, id: string): Point => seatPoint(layout, seats, id) ?? layout.me;

const basePoint = (layout: ArenaLayout, seats: SeatMap, pose: PoseSnapshot): Point => {
  const home = homeOf(layout, seats, pose.playerId);
  const target = pointOfTarget(layout, seats, pose.target);
  return target ? lerpPoint(home, target, pose.t) : home;
};

const posePoint = (layout: ArenaLayout, seats: SeatMap, pose: PoseSnapshot, depth: number): Point => {
  if (pose.aim && depth < 3 && pose.target?.kind === "attack") {
    return resolveAim(layout, seats, pose.playerId, pose.aim, false, pose.target.targetId, depth + 1).stop;
  }
  return basePoint(layout, seats, pose);
};

/** 공격자의 도착 지점(stop)과 효과(충격파·스파크·숫자) 위치(impact). recoil 이면 부딪힌 뒤 물러난 자리 */
export const resolveAim = (
  layout: ArenaLayout,
  seats: SeatMap,
  attackerId: string,
  aim: AttackAim,
  recoil: boolean,
  victimId?: string,
  depth = 0,
): { stop: Point; impact: Point } => {
  const home = homeOf(layout, seats, attackerId);
  if (aim.kind === "clash") {
    const self = posePoint(layout, seats, aim.self, depth);
    const other = posePoint(layout, seats, aim.other, depth);
    const gap = 1 - IMPACT_T.attack;
    const stop = lerpPoint(self, other, 0.5 - gap / 2);
    return { stop: recoil ? lerpPoint(stop, homeOf(layout, seats, aim.self.playerId), CLASH_RECOIL) : stop, impact: lerpPoint(self, other, 0.5) };
  }
  const victim =
    aim.kind === "moving"
      ? posePoint(layout, seats, aim.victim, depth)
      : victimId
        ? homeOf(layout, seats, victimId)
        : null;
  if (!victim) return { stop: home, impact: home };
  return { stop: lerpPoint(home, victim, IMPACT_T.attack), impact: victim };
};
