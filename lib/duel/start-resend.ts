/**
 * 호스트의 start 다시 보내기.
 * broadcast 는 잃어버릴 수 있다. 상대가 start 를 못 받으면 둘 다 영원히 기다리므로,
 * 호스트는 마지막으로 보낸 start 를 기억했다가 상대가 받은 게 확인될 때까지 START_RESEND_INTERVAL_MS 마다 다시 보낸다.
 * 같은 start 를 여러 번 받아도 리듀서(machine.ts)가 무시한다. 시작 시각(startAt)은 처음 값 그대로 보낸다
 * (받는 쪽은 localStartAt 으로 남은 시간을 보정한다).
 *
 * 상대가 받았는지는 presence 로 본다:
 *   - 다음 판·재대결: 상대 presence 의 round 가 start 번호보다 작으면 못 받은 것
 *   - 대기실 첫 판: 번호가 그대로라, 같은 번호에서 아직 준비(ready=true) 상태면 못 받은 것(받으면 준비가 풀린다)
 *   - 상대의 이번 판 progress·finish 가 오면 확실히 받은 것
 * 상대가 끝내 응답하지 않을 때 트래픽이 끝없이 나가지 않도록 START_RESEND_MAX 번까지만 보낸다.
 */
import { hostId, opponentOf, type DuelState } from "./machine";
import type { DuelEvent } from "./protocol";

export type StartEvent = Extract<DuelEvent, { type: "start" }>;

export const START_RESEND_INTERVAL_MS = 1000;
/** 다시 보내기 최대 횟수(약 15초) */
export const START_RESEND_MAX = 15;

export interface PendingStart {
  event: StartEvent;
  /** 마지막으로 보낸 시각(처음 보낸 시각 포함) */
  lastSentAt: number;
  /** 다시 보낸 횟수(처음 보낸 것은 세지 않음) */
  resends: number;
}

export const pendingStartOf = (event: StartEvent, now: number): PendingStart => ({ event, lastSentAt: now, resends: 0 });

/** 상대 presence 로 보아 이 start 를 아직 못 받았는지 */
export const opponentAwaitingStart = (s: DuelState, event: StartEvent): boolean => {
  const opp = opponentOf(s);
  const meta = opp && s.members.find((m) => m.playerId === opp.playerId);
  if (!meta) return false;
  return meta.round < event.round || (meta.round === event.round && meta.ready);
};

/** 이 판의 start 를 계속 챙겨야 하는지(아니면 기억을 버린다) */
const stillPending = (s: DuelState, event: StartEvent): boolean => {
  if (s.phase !== "countdown" && s.phase !== "playing") return false;
  if (s.round !== event.round || s.startedBy !== s.meId || event.playerId !== s.meId) return false;
  if (hostId(s) !== s.meId) return false;
  const opp = opponentOf(s);
  if (!opp || s.progress[opp.playerId] || s.results[opp.playerId]) return false;
  return opponentAwaitingStart(s, event);
};

export interface StartResendStep {
  /** 지금 pending.event 를 다시 보낼지 */
  send: boolean;
  /** 다음에 기억할 값(null 이면 그만) */
  pending: PendingStart | null;
}

export const stepStartResend = (s: DuelState, pending: PendingStart | null, now: number): StartResendStep => {
  if (!pending || !stillPending(s, pending.event) || pending.resends >= START_RESEND_MAX) return { send: false, pending: null };
  if (now - pending.lastSentAt < START_RESEND_INTERVAL_MS) return { send: false, pending };
  return { send: true, pending: { event: pending.event, lastSentAt: now, resends: pending.resends + 1 } };
};
