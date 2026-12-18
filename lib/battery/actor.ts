/**
 * 아레나 캐릭터 상태 머신(순수). 시간(now)과 이벤트만 받아 다음 상태를 돌려준다. 화면은 actorPlacement 로 위치를 정해
 * transform 으로만 그린다. 판정과는 무관한 연출이다(입력창은 어떤 상태에서도 막지 않는다).
 *
 *   idle ──입력(목표 1개로 정해짐)──▶ approaching ──제출──▶ dashing
 *   approaching ──입력 비움/틀림/목표 사라짐/TTL──▶ returning ──▶ idle
 *   dashing ──바닥 도착 & 성공──▶ carrying ──좌석 도착──▶ idle
 *   dashing ──상대 도착 & 성공──▶ bumping(히트스톱) ──튕김──▶ returning ──▶ idle
 *   dashing ──거절(채감/늦음)·결과 안 옴──▶ returning ──▶ idle
 *   (피격) any ──▶ knocked ──▶ 하던 입력으로
 *   (0칸) any ──▶ poweroff
 *
 * 돌진·운반·튕김 중 들어온 입력은 마지막 1개만 기억했다가 끝나면 바로 그 목표로 간다.
 */
import { APPROACH_CAP, IMPACT_T, approachT } from "./arena";
import type { AttackAim } from "./clash";
import { sameTarget, type IntentPayload, type IntentTarget } from "./intent";

export type ActorMode = "idle" | "approaching" | "dashing" | "carrying" | "bumping" | "returning" | "knocked" | "poweroff";
export type DashOutcome = "pending" | "pickup" | "attack";

export const DASH_MS = 150;
export const HITSTOP_MS = 60;
export const BUMP_MS = 110;
export const RETURN_MS = 260;
export const CARRY_MS = 300;
export const KNOCK_MS = 220;
/** 돌진 뒤 방장 결과를 기다리는 최대 시간(이 뒤에는 그냥 돌아온다) */
export const PENDING_MAX_MS = 700;

export interface Actor {
  mode: ActorMode;
  /** 향하는(또는 방금 다녀온) 목표 */
  target: IntentTarget | null;
  /** 입력 진행률 0..1(approaching·knocked 뒤 이어서) */
  progress: number;
  /** dashing 의 결과 */
  outcome: DashOutcome | null;
  /** 지금 상태가 시작된 시각 */
  since: number;
  /** 다음 단계로 넘어갈 시각(없으면 null) */
  until: number | null;
  /** 돌진·운반·튕김 중 들어온 마지막 입력 */
  queued: IntentPayload | null;
  /** 공격 돌진의 도착 지점 종류(동시 맞공격·이동 중 상대). null 이면 기존처럼 상대 좌석 */
  aim: AttackAim | null;
}

export type ActorEvent =
  | { type: "intent"; intent: IntentPayload | null }
  /** 내가 제출(결과 모름) 또는 결과를 아는 돌진 */
  | { type: "dash"; target: IntentTarget; outcome: DashOutcome; aim?: AttackAim | null }
  /** 방장이 확정한 행동(recentActions) */
  | { type: "confirm"; target: IntentTarget; outcome: "pickup" | "attack"; aim?: AttackAim | null }
  /** 이미 시작된 공격 돌진의 도착 지점을 바꾼다(뒤늦게 확인된 동시 맞공격) */
  | { type: "aim"; aim: AttackAim }
  /** 방장이 거절(채갔어요·늦었어요) */
  | { type: "reject" }
  | { type: "knock" }
  | { type: "power"; alive: boolean }
  | { type: "reset" };

export const IDLE_ACTOR: Actor = { mode: "idle", target: null, progress: 0, outcome: null, since: 0, until: null, queued: null, aim: null };

const BUSY: readonly ActorMode[] = ["dashing", "carrying", "bumping"];

const hasTarget = (i: IntentPayload | null): i is IntentPayload & { target: IntentTarget } => i !== null && i.target !== null && i.progress > 0;

const idleAt = (now: number): Actor => ({ ...IDLE_ACTOR, since: now });

const approach = (i: IntentPayload & { target: IntentTarget }, now: number, since = now): Actor => ({
  ...IDLE_ACTOR,
  mode: "approaching",
  target: i.target,
  progress: i.progress,
  since,
});

const returning = (a: Actor, now: number): Actor => ({ ...a, mode: "returning", outcome: null, since: now, until: now + RETURN_MS });

const dash = (target: IntentTarget, outcome: DashOutcome, now: number, aim: AttackAim | null = null): Actor => ({
  ...IDLE_ACTOR,
  mode: "dashing",
  target,
  outcome,
  since: now,
  until: now + DASH_MS,
  aim: target.kind === "attack" ? aim : null,
});

/** 돌진·운반 등이 끝났을 때: 기억한 입력이 있으면 그 목표로, 없으면 쉰다 */
const finish = (a: Actor, now: number): Actor => (hasTarget(a.queued) ? approach(a.queued, now) : idleAt(now));

/** 돌진이 임팩트 지점에 닿았을 때 */
const arrive = (a: Actor, now: number): Actor => {
  if (a.outcome === "pickup") return { ...a, mode: "carrying", since: now, until: now + CARRY_MS };
  if (a.outcome === "attack") return { ...a, mode: "bumping", since: now, until: now + HITSTOP_MS + BUMP_MS };
  const giveUp = a.since + DASH_MS + PENDING_MAX_MS;
  return now < giveUp ? (a.until === giveUp ? a : { ...a, until: giveUp }) : returning(a, now);
};

const onIntent = (a: Actor, intent: IntentPayload | null, now: number): Actor => {
  if (BUSY.includes(a.mode)) return a.queued === intent ? a : { ...a, queued: intent };
  if (a.mode === "knocked") return hasTarget(intent) ? { ...a, target: intent.target, progress: intent.progress } : { ...a, target: null, progress: 0 };
  if (hasTarget(intent)) {
    if (a.mode === "approaching" && sameTarget(a.target, intent.target) && a.progress === intent.progress) return a;
    return approach(intent, now, a.mode === "approaching" && sameTarget(a.target, intent.target) ? a.since : now);
  }
  return a.mode === "approaching" ? returning(a, now) : a;
};

const onConfirm = (
  a: Actor,
  target: IntentTarget,
  outcome: "pickup" | "attack",
  now: number,
  event: Extract<ActorEvent, { type: "confirm" }>,
): Actor => {
  if (a.mode !== "dashing" || a.outcome !== "pending" || !sameTarget(a.target, target))
    return { ...dash(target, outcome, now, event.aim ?? null), queued: a.queued };
  const next = { ...a, outcome, aim: event.aim !== undefined ? event.aim : a.aim };
  return now >= a.since + DASH_MS ? arrive(next, now) : next;
};

export const stepActor = (a: Actor, event: ActorEvent, now: number): Actor => {
  if (event.type === "reset") return IDLE_ACTOR;
  if (event.type === "power") {
    if (!event.alive) return a.mode === "poweroff" ? a : { ...IDLE_ACTOR, mode: "poweroff", since: now };
    return a.mode === "poweroff" ? idleAt(now) : a;
  }
  if (a.mode === "poweroff") return a;
  switch (event.type) {
    case "intent":
      return onIntent(a, event.intent, now);
    case "dash":
      return dash(event.target, event.outcome, now, event.aim ?? null);
    case "confirm":
      return onConfirm(a, event.target, event.outcome, now, event);
    case "aim":
      return (a.mode === "dashing" || a.mode === "bumping") && a.target?.kind === "attack" ? { ...a, aim: event.aim } : a;
    case "reject":
      return a.mode === "dashing" ? returning(a, now) : a;
    case "knock": {
      const under = a.mode === "approaching" ? { target: a.target, progress: a.progress } : hasTarget(a.queued) ? a.queued : { target: null, progress: 0 };
      return { ...IDLE_ACTOR, mode: "knocked", target: under.target, progress: under.progress, since: now, until: now + KNOCK_MS };
    }
  }
};

/** 시간이 흘러 다음 단계로 넘어갈 때. 마감 전이면 같은 객체 */
export const tickActor = (a: Actor, now: number): Actor => {
  if (a.until === null || now < a.until) return a;
  switch (a.mode) {
    case "dashing":
      return arrive(a, now);
    case "bumping":
      return hasTarget(a.queued) ? approach(a.queued, now) : returning(a, now);
    case "carrying":
    case "returning":
      return finish(a, now);
    case "knocked":
      return a.target !== null && a.progress > 0 ? approach({ target: a.target, progress: a.progress }, now) : idleAt(now);
    default:
      return a;
  }
};

/** 다음에 tickActor 를 불러야 할 시각 */
export const actorDeadline = (a: Actor): number | null => a.until;

/** 집(좌석) → 목표 사이 어디에 있어야 하는지(t: 0 집, 1 목표) */
export const actorPlacement = (a: Actor): { target: IntentTarget | null; t: number } => {
  switch (a.mode) {
    case "approaching":
      return { target: a.target, t: Math.min(APPROACH_CAP, approachT(a.progress)) };
    case "dashing":
    case "bumping":
      return a.target ? { target: a.target, t: IMPACT_T[a.target.kind] } : { target: null, t: 0 };
    case "carrying":
    case "returning":
      return { target: a.target, t: 0 };
    default:
      return { target: null, t: 0 };
  }
};

export type Actors = Readonly<Record<string, Actor>>;

/** 한 사람에게 이벤트. 없는 사람은 IDLE 에서 시작, 바뀐 게 없으면 같은 객체 */
export const stepActors = (actors: Actors, id: string, event: ActorEvent, now: number): Actors => {
  const cur = actors[id] ?? IDLE_ACTOR;
  const next = stepActor(cur, event, now);
  return next === cur ? actors : { ...actors, [id]: next };
};

/** 마감이 지난 캐릭터를 다음 단계로. 바뀐 게 없으면 같은 객체 */
export const tickActors = (actors: Actors, now: number): Actors => {
  let out: Record<string, Actor> | null = null;
  for (const [id, a] of Object.entries(actors)) {
    const next = tickActor(a, now);
    if (next !== a) (out ??= { ...actors })[id] = next;
  }
  return out ?? actors;
};

/** 가장 이른 다음 마감 */
export const nextActorsDeadline = (actors: Actors): number | null => {
  let next: number | null = null;
  for (const a of Object.values(actors)) if (a.until !== null && (next === null || a.until < next)) next = a.until;
  return next;
};
