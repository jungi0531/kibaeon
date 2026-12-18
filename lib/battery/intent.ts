/**
 * 아레나 연출용 intent(순수). "지금 이 목표를 치는 중"을 다른 참가자에게 알려 캐릭터가 그쪽으로 다가가게 한다.
 * 판정과 무관하다 — 잃어버리거나 늦어도 결과는 바뀌지 않는다.
 *
 * 보내는 쪽: 방장 중계 없이 각자 직접 브로드캐스트. 같은 목표의 진행률 변화는 INTENT_THROTTLE_MS 쓰로틀,
 *   목표가 바뀌거나 초기화되면 즉시, 값이 같으면 보내지 않는다(메시지 예산).
 * 받는 쪽: 참가자·현재 판·더 새 seq 만 받고, INTENT_TTL_MS 가 지났거나 바닥 배터리 spawnId 가 바뀌었거나
 *   공격 대상이 탈락했으면 무시해 캐릭터를 자리로 돌려보낸다.
 */
import { isAlive, playerOf, type BatteryGame, type SlotId } from "./engine";
import { jamoProgress } from "./progress";
import type { BatteryIntentEvent } from "./protocol";

export const INTENT_THROTTLE_MS = 180;
export const INTENT_TTL_MS = 2500;
/** 진행률 양자화 단위(메시지 크기·빈도를 줄인다) */
export const INTENT_STEP = 0.05;

/** 캐릭터가 향하는 목표: 상대 공격 / 바닥 배터리(spawnId 로 같은 배터리인지 확인) */
export type IntentTarget = { kind: "attack"; targetId: string } | { kind: "floor"; slotId: SlotId; spawnId: number };

export interface IntentPayload {
  target: IntentTarget | null;
  progress: number;
}

export const NO_INTENT: IntentPayload = { target: null, progress: 0 };

/** 0..1 로 자르고 0.05 단위로 반올림 */
export const quantizeProgress = (p: number): number => {
  if (!Number.isFinite(p)) return 0;
  const clamped = Math.min(1, Math.max(0, p));
  return Math.round(Math.round(clamped / INTENT_STEP) * INTENT_STEP * 100) / 100;
};

export const sameTarget = (a: IntentTarget | null, b: IntentTarget | null): boolean => {
  if (a === null || b === null) return a === b;
  if (a.kind === "attack") return b.kind === "attack" && a.targetId === b.targetId;
  return b.kind === "floor" && a.slotId === b.slotId && a.spawnId === b.spawnId;
};

const samePayload = (a: IntentPayload, b: IntentPayload): boolean => sameTarget(a.target, b.target) && a.progress === b.progress;

/** intentFor 가 보는 목표 모양(room.ts 의 MyTargets 와 같은 구조) */
export interface IntentTargets {
  attacks: readonly { playerId: string; word: string }[];
  floors: readonly { slotId: SlotId; spawnId: number; word: string }[];
}

/** 고정한 단어(lockTarget)와 입력 → 보낼 intent. 목표가 없거나 맞지 않으면 초기화 */
export const intentFor = (word: string | null, input: string, targets: IntentTargets): IntentPayload => {
  if (word === null) return NO_INTENT;
  const progress = jamoProgress(input, word);
  if (progress <= 0) return NO_INTENT;
  const attack = targets.attacks.find((a) => a.word === word);
  if (attack) return { target: { kind: "attack", targetId: attack.playerId }, progress: quantizeProgress(progress) };
  const floor = targets.floors.find((f) => f.word === word);
  if (floor) return { target: { kind: "floor", slotId: floor.slotId, spawnId: floor.spawnId }, progress: quantizeProgress(progress) };
  return NO_INTENT;
};

export interface SentIntent {
  payload: IntentPayload;
  at: number;
}

export type IntentSendDecision = { kind: "send" } | { kind: "skip" } | { kind: "wait"; at: number };

/** 지금 보낼지, 건너뛸지, 언제 보낼지 */
export const intentSendDecision = (last: SentIntent | null, next: IntentPayload, now: number): IntentSendDecision => {
  if (last === null) return next.target === null ? { kind: "skip" } : { kind: "send" };
  if (samePayload(last.payload, next)) return { kind: "skip" };
  if (!sameTarget(last.payload.target, next.target)) return { kind: "send" };
  const due = last.at + INTENT_THROTTLE_MS;
  return now >= due ? { kind: "send" } : { kind: "wait", at: due };
};

/** 받은 intent(받은 시각은 내 시계) */
export interface ReceivedIntent extends IntentPayload {
  seq: number;
  at: number;
}

export type IntentStore = Readonly<Record<string, ReceivedIntent>>;

/** 받은 intent 를 저장. 현재 판의 살아 있는 다른 참가자가 보낸 더 새 seq 만. 아니면 같은 객체 */
export const receiveIntent = (store: IntentStore, event: BatteryIntentEvent, now: number, game: BatteryGame | null, meId: string): IntentStore => {
  if (!game || event.game !== game.game || event.playerId === meId) return store;
  const sender = playerOf(game, event.playerId);
  if (!sender || !isAlive(sender)) return store;
  const prev = store[event.playerId];
  if (prev && event.seq <= prev.seq) return store;
  return { ...store, [event.playerId]: { target: event.target, progress: event.progress, seq: event.seq, at: now } };
};

const targetAlive = (senderId: string, target: IntentTarget, game: BatteryGame): boolean => {
  if (target.kind === "floor") {
    const slot = game.slots[target.slotId];
    return slot.word !== null && slot.spawnId === target.spawnId;
  }
  if (target.targetId === senderId) return false;
  const victim = playerOf(game, target.targetId);
  return victim !== undefined && isAlive(victim) && victim.attackWord !== null;
};

/** 지금 화면에 반영할 intent. 만료·목표 사라짐·보낸 사람 탈락이면 null(자리로 돌아감) */
export const liveIntent = (senderId: string, intent: ReceivedIntent | undefined, game: BatteryGame, now: number): IntentPayload | null => {
  if (!intent || intent.target === null || now - intent.at > INTENT_TTL_MS) return null;
  const sender = playerOf(game, senderId);
  if (!sender || !isAlive(sender) || !targetAlive(senderId, intent.target, game)) return null;
  return { target: intent.target, progress: intent.progress };
};

/** 목표가 있는 intent 중 지금 이후 가장 먼저 만료되는 시각(이 시각에 다시 그리면 자리로 돌아간다) */
export const nextIntentExpiry = (store: IntentStore, now: number): number | null => {
  let next: number | null = null;
  for (const intent of Object.values(store)) {
    if (intent.target === null) continue;
    const expiry = intent.at + INTENT_TTL_MS + 1;
    if (expiry > now && (next === null || expiry < next)) next = expiry;
  }
  return next;
};
