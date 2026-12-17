/**
 * 대결 화면이 그리는 값(문구·버튼 상태·남은 시간 등)을 상태에서 계산하는 순수 함수.
 * 컴포넌트는 이 결과를 그리기만 한다.
 */
import type { MatchResultRow } from "./records";
import { COUNTDOWN_MS, type DuelEvent } from "./protocol";
import {
  hostId,
  isOpponentReady,
  opponentAvailable,
  opponentOf,
  outcome,
  participants,
  type DuelState,
  type Outcome,
  type RosterEntry,
} from "./machine";
import { randomSentence } from "@/lib/sentences";

/** 마감까지 남은 초(올림). 마감이 없으면 null */
export const secondsLeft = (deadline: number | null, now: number): number | null =>
  deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));

export const resultHeadline = (result: Outcome, meId: string): string => {
  if (result.kind === "draw") return "비겼어요!";
  if (result.kind === "none") return "경기가 끝났어요";
  if (result.winnerId !== meId) return "아쉽게 졌어요";
  return result.byForfeit ? "상대가 나갔어요 — 부전승이에요" : "이겼어요!";
};

/** 결과 목록은 나를 먼저 */
export const meFirst = (roster: readonly RosterEntry[], meId: string): RosterEntry[] =>
  [...roster].sort((a, b) => Number(b.playerId === meId) - Number(a.playerId === meId));

export interface RematchControl {
  label: string;
  disabled: boolean;
  hint: string;
}

export const rematchControl = (s: DuelState): RematchControl => {
  if (!opponentAvailable(s)) return { label: "대기실로", disabled: false, hint: "상대가 방을 나갔어요." };
  if (s.rematchBy.includes(s.meId)) {
    return { label: "상대를 기다리는 중…", disabled: true, hint: "둘 다 누르면 대기실로 돌아가요." };
  }
  if (s.rematchBy.length > 0) {
    return { label: "다시 하기 (상대가 원해요)", disabled: false, hint: "상대가 한 번 더 하고 싶어 해요." };
  }
  return { label: "다시 하기", disabled: false, hint: "" };
};

export interface LobbySeat {
  playerId: string;
  nickname: string;
  isMe: boolean;
  isHost: boolean;
  ready: boolean;
}

/** 대기실 두 자리(빈자리는 null) */
export const lobbySeats = (s: DuelState): [LobbySeat | null, LobbySeat | null] => {
  const host = hostId(s);
  const seat = (p: RosterEntry | undefined): LobbySeat | null => {
    if (!p) return null;
    const isMe = p.playerId === s.meId;
    return { playerId: p.playerId, nickname: p.nickname, isMe, isHost: p.playerId === host, ready: isMe ? s.myReady : isOpponentReady(s) };
  };
  const [first, second] = participants(s);
  return [seat(first), seat(second)];
};

export const lobbyHint = (s: DuelState): string => {
  if (!opponentOf(s)) return "친구가 들어오면 둘 다 준비를 눌러요.";
  if (!s.myReady) return "준비를 누르면 시작해요.";
  return isOpponentReady(s) ? "곧 시작해요!" : "상대가 준비하길 기다리는 중…";
};

/** 호스트가 보내는 start 이벤트. 직전 문장은 고르지 않는다 */
export const buildStartEvent = (args: {
  meId: string;
  round: number;
  lastSentenceId: number | undefined;
  now: number;
  rng?: () => number;
}): Extract<DuelEvent, { type: "start" }> => ({
  type: "start",
  playerId: args.meId,
  round: args.round,
  sentenceId: randomSentence(args.lastSentenceId, args.rng).id,
  startAt: args.now + COUNTDOWN_MS,
});

/** 경기가 끝났고 내가 완주했을 때만 기록할 행 */
export const matchResultRow = (s: DuelState, roomCode: string, nickname: string): MatchResultRow | null => {
  const mine = s.results[s.meId];
  if (s.phase !== "finished" || !mine) return null;
  const result = outcome(s);
  return {
    room_code: roomCode,
    nickname,
    wpm: mine.wpm,
    accuracy: mine.accuracy,
    time_ms: mine.timeMs,
    won: result.kind === "win" && result.winnerId === s.meId,
  };
};

export const inviteUrl = (origin: string, code: string): string => `${origin.replace(/\/+$/, "")}/duel/${code}`;
