/**
 * 대결 화면이 그리는 값(문구·버튼 상태·남은 시간 등)을 상태에서 계산하는 순수 함수.
 * 컴포넌트는 이 결과를 그리기만 한다.
 */
import type { MatchResultRow } from "./records";
import { COUNTDOWN_MS, RECONNECT_GRACE_MS, type DuelEvent, type SlipEvent } from "./protocol";
import { bestSeriesSlip, shareSlip, type SharedSlip, type Slip, type SlipKind } from "./slips";
import type { CharacterId } from "@/lib/characters";
import {
  characterOf,
  countdownSeconds,
  hostId,
  isOpponentReady,
  opponentAvailable,
  opponentOf,
  participants,
  seriesOutcome,
  type DuelState,
  type Phase,
  type RosterEntry,
} from "./machine";
import { disambiguateNicknames } from "./nicknames";
import { BEST_OF, pickSentence, roundMarks, roundWins, type RoundMark, type RoundRecord } from "./series";
import { formatSeconds } from "@/lib/practice";

/** 마감까지 남은 초(올림). 마감이 없으면 null */
export const secondsLeft = (deadline: number | null, now: number): number | null =>
  deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));

/** 경기 화면에 보이는 시간 값들 */
export interface PlayClock {
  /** 카운트다운 남은 초(카운트다운이 아니면 0) */
  countdown: number;
  /** 내 경과 시간(ms). 카운트다운 중 0, 완주하면 완주 시각에서 멈춤 */
  elapsedMs: number;
  /** 상대 재접속 대기 남은 초 */
  goneLeft: number | null;
  /** 상대 완주 후 마감까지 남은 초 */
  graceLeft: number | null;
}

export const playClock = (s: DuelState, now: number, finishedAt: number | null): PlayClock => {
  const counting = s.phase === "countdown";
  const end = finishedAt ?? now;
  return {
    countdown: countdownSeconds(s, now),
    elapsedMs: counting || s.startAt === null ? 0 : Math.max(0, end - s.startAt),
    goneLeft: secondsLeft(s.opponentGoneSince === null ? null : s.opponentGoneSince + RECONNECT_GRACE_MS, now),
    graceLeft: secondsLeft(s.finishDeadline, now),
  };
};

/** 화면 시계 키: 보이는 값(초 단위 남은 시간, 0.1초 단위 경과)이 바뀔 때만 바뀐다 */
export const playClockKey = (s: DuelState, now: number, finishedAt: number | null): string => {
  const c = playClock(s, now, finishedAt);
  return `${c.countdown}|${formatSeconds(c.elapsedMs)}|${c.goneLeft}|${c.graceLeft}`;
};

/** 결과 목록은 나를 먼저 */
export const meFirst = (roster: readonly RosterEntry[], meId: string): RosterEntry[] =>
  [...roster].sort((a, b) => Number(b.playerId === meId) - Number(a.playerId === meId));

/** 숫자 뒤 조사 "(으)로": 0(영)·3(삼)·6(육)은 받침이 있어 "으로" */
const withRo = (n: number): string => `${n}${/[036]$/.test(String(n)) ? "으로" : "로"}`;

/** 시리즈 결과 제목(점수는 내 점수 먼저) */
export const seriesHeadline = (s: DuelState): string => {
  const result = seriesOutcome(s);
  if (result.kind === "none") return "대결이 끝났어요";
  if (result.byForfeit && result.winnerId === s.meId) return "상대가 나갔어요 — 부전승이에요";
  const opp = opponentOf(s);
  const mine = roundWins(s.rounds, s.meId);
  const theirs = opp ? roundWins(s.rounds, opp.playerId) : 0;
  return result.winnerId === s.meId ? `${mine} : ${withRo(theirs)} 이겼어요!` : `${mine} : ${withRo(theirs)} 아쉽게 졌어요`;
};

export type RematchStatus = "idle" | "opponentWants" | "waiting" | "starting" | "timedOut" | "opponentLeft";

export interface RematchControl {
  status: RematchStatus;
  label: string;
  disabled: boolean;
  /** 버튼을 누르면: 다시 하기 이벤트 / 대기실로 */
  action: "rematch" | "lobby";
  hint: string;
}

export const rematchControl = (s: DuelState): RematchControl => {
  if (!opponentAvailable(s)) {
    return { status: "opponentLeft", label: "대기실로", disabled: false, action: "lobby", hint: "상대가 방을 나갔어요." };
  }
  const mine = s.rematchBy.includes(s.meId);
  const theirs = s.rematchBy.some((id) => id !== s.meId);
  if (mine && theirs) return { status: "starting", label: "곧 시작해요!", disabled: true, action: "rematch", hint: "새 대결을 준비하는 중이에요." };
  if (s.rematchTimedOut) {
    return { status: "timedOut", label: "대기실로", disabled: false, action: "lobby", hint: "상대가 답이 없어요. 대기실에서 다시 만나요." };
  }
  if (mine) {
    return { status: "waiting", label: "상대를 기다리는 중…", disabled: true, action: "rematch", hint: "상대도 누르면 바로 시작해요." };
  }
  if (theirs) {
    return { status: "opponentWants", label: "다시 하기 (상대가 원해요)", disabled: false, action: "rematch", hint: "상대가 한 번 더 하고 싶어 해요." };
  }
  return { status: "idle", label: "다시 하기", disabled: false, action: "rematch", hint: `누르면 바로 ${BEST_OF}판을 다시 해요.` };
};

/** 지금 몇 번째 판인지(판 사이에는 방금 끝난 판) */
export const roundNumber = (s: DuelState): number =>
  s.phase === "between" || s.phase === "finished" ? Math.max(1, s.rounds.length) : s.rounds.length + 1;

/** 점수판 위 문구: 경기 중엔 몇 라운드, 판 사이엔 지금 점수, "최종" 은 시리즈가 끝났을 때만 */
/** 타자 화면(카운트다운·경기 중)인지. 모바일에서 머리말을 접어 입력창이 가상 키보드 위에 남게 한다 */
export const isTypingScreen = (phase: Phase): boolean => phase === "countdown" || phase === "playing";

export const scoreCaption = (s: DuelState): string => {
  switch (s.phase) {
    case "lobby":
      return "";
    case "countdown":
    case "playing":
      return `${roundNumber(s)}라운드`;
    case "between":
      return "지금 점수";
    case "finished":
      return "최종 점수";
  }
};

export interface ScoreSide {
  playerId: string;
  name: string;
  isMe: boolean;
  wins: number;
  marks: RoundMark[];
  character: CharacterId;
}

/** 점수판 두 칸(나 먼저) */
export const scoreSides = (s: DuelState): ScoreSide[] => {
  const names = roomNicknames(s);
  return meFirst(participants(s), s.meId).map((p) => ({
    playerId: p.playerId,
    name: names.get(p.playerId) ?? p.nickname,
    isMe: p.playerId === s.meId,
    wins: roundWins(s.rounds, p.playerId),
    marks: roundMarks(s.rounds, p.playerId),
    character: characterOf(s, p.playerId),
  }));
};

export interface RoundBanner {
  number: number;
  winnerId: string | null;
  headline: string;
  next: string;
}

/** 판 사이 화면 문구 */
export const roundBanner = (s: DuelState): RoundBanner | null => {
  const last = s.phase === "between" ? s.rounds[s.rounds.length - 1] : undefined;
  if (!last) return null;
  const number = s.rounds.length;
  if (last.winnerId === null) return { number, winnerId: null, headline: `${number}라운드는 비겼어요`, next: "점수 없이 한 판 더 해요" };
  const name = roomNicknames(s).get(last.winnerId) ?? "상대";
  const headline = last.winnerId === s.meId ? `${number}라운드는 내가 가져왔어요!` : `${number}라운드는 ${name} 님이 가져갔어요`;
  return { number, winnerId: last.winnerId, headline, next: `곧 ${number + 1}라운드를 시작해요` };
};

/** 호스트가 다음 문장을 고를 때 뺄 문장: 이번(또는 방금 끝난) 시리즈에서 쓴 것 */
export const sentencesToAvoid = (s: DuelState): number[] => {
  if (s.phase === "lobby") return [];
  const ids = s.rounds.map((r) => r.sentenceId);
  return s.sentenceId !== null && !ids.includes(s.sentenceId) ? [...ids, s.sentenceId] : ids;
};

/** 방금 끝난 판(판 사이·시리즈 결과에서만). 기록은 판마다 한 행 */
export const lastRound = (s: DuelState): RoundRecord | null =>
  s.phase === "between" || s.phase === "finished" ? (s.rounds[s.rounds.length - 1] ?? null) : null;

export interface LobbySeat {
  playerId: string;
  nickname: string;
  isMe: boolean;
  isHost: boolean;
  ready: boolean;
}

/**
 * 방 안에서 보일 이름(playerId → 이름). 같은 이름은 들어온 순서로 "(2)" 를 붙인다.
 * 대기실·경기 중엔 참가자(participants), 결과 화면도 같은 명단(경기 때 고정한 roster)을 기준으로 해서
 * 양쪽 화면이 같은 이름을 본다.
 */
export const roomNicknames = (s: DuelState): Map<string, string> => {
  const list = participants(s);
  const ids = new Set(list.map((p) => p.playerId));
  return disambiguateNicknames(s.phase === "lobby" ? list : [...list, ...s.roster.filter((p) => !ids.has(p.playerId))]);
};

/** 대기실 두 자리(빈자리는 null) */
export const lobbySeats = (s: DuelState): [LobbySeat | null, LobbySeat | null] => {
  const host = hostId(s);
  const names = roomNicknames(s);
  const seat = (p: RosterEntry | undefined): LobbySeat | null => {
    if (!p) return null;
    const isMe = p.playerId === s.meId;
    return { playerId: p.playerId, nickname: names.get(p.playerId) ?? p.nickname, isMe, isHost: p.playerId === host, ready: isMe ? s.myReady : isOpponentReady(s) };
  };
  const [first, second] = participants(s);
  return [seat(first), seat(second)];
};

export const lobbyHint = (s: DuelState): string => {
  if (!opponentOf(s)) return "친구가 들어오면 둘 다 준비를 눌러요.";
  if (!s.myReady) return "준비를 누르면 시작해요.";
  return isOpponentReady(s) ? "곧 시작해요!" : "상대가 준비하길 기다리는 중…";
};

/** 호스트가 보내는 start 이벤트. 쓴 문장은 고르지 않는다 */
export const buildStartEvent = (args: {
  meId: string;
  round: number;
  usedSentenceIds: readonly number[];
  now: number;
  rng?: () => number;
}): Extract<DuelEvent, { type: "start" }> => ({
  type: "start",
  playerId: args.meId,
  round: args.round,
  sentenceId: pickSentence(args.usedSentenceIds, args.rng).id,
  startAt: args.now + COUNTDOWN_MS,
});

/** 게스트 기록: 판이 끝났고 내가 완주했을 때만, 판마다 한 행 */
export const matchResultRow = (s: DuelState, roomCode: string, nickname: string): MatchResultRow | null => {
  const round = lastRound(s);
  const mine = round?.results[s.meId];
  if (!round || !mine) return null;
  return {
    room_code: roomCode,
    nickname,
    wpm: mine.wpm,
    accuracy: mine.accuracy,
    time_ms: mine.timeMs,
    won: round.winnerId === s.meId,
  };
};

export const inviteUrl = (origin: string, code: string): string => `${origin.replace(/\/+$/, "")}/duel/${code}`;

/* ------------------------------------------------------------------ 오타 명장면 */

/** 결과 화면에서 상대 오타를 기다리는 최대 시간. 지나면 받은 것(없으면 깔끔)으로 보여 준다 */
export const SLIP_WAIT_MS = 3000;

export const SLIP_LABELS: Record<SlipKind, string> = {
  hanyeong: "한영키의 배신",
  word: "손가락이 미끄러진 순간",
  erased: "지우기 직전의 그 글자",
};

export type SlipCardStatus = "pending" | "clean" | "gone" | "slip";

export interface SlipCard {
  playerId: string;
  name: string;
  isMe: boolean;
  status: SlipCardStatus;
  slip?: Exclude<SharedSlip, { kind: "none" }>;
  label?: string;
}

/**
 * 결과 화면의 두 장면(나 먼저). 마지막 판 번호의 것이 오면 확정.
 * 아직이면 기다리는 중 → waitedOut(SLIP_WAIT_MS 지남) 뒤엔 받은 것, 없으면 깔끔(나간 사람은 "gone").
 */
export const slipCards = (s: DuelState, waitedOut: boolean): SlipCard[] => {
  const last = lastRound(s)?.round ?? s.round;
  return scoreSides(s).map(({ playerId, name, isMe }) => {
    const base = { playerId, name, isMe };
    const entry = s.slips[playerId];
    if (!entry || (entry.round < last && !waitedOut)) {
      if (!waitedOut) return { ...base, status: "pending" };
      return { ...base, status: s.forfeitBy === playerId ? "gone" : "clean" };
    }
    const { slip } = entry;
    return slip.kind === "none" ? { ...base, status: "clean" } : { ...base, status: "slip", slip, label: SLIP_LABELS[slip.kind] };
  });
};

/** 판이 끝났을 때 보낼 내 오타: 이번 시리즈 판들에서 고른 하나(없으면 none). 판 사이·결과가 아니면 null */
export const mySlipEvent = (s: DuelState, byRound: ReadonlyMap<number, readonly Slip[]>): SlipEvent | null => {
  const round = lastRound(s);
  if (!round) return null;
  const best = bestSeriesSlip(byRound, s.rounds.map((r) => r.round));
  return { type: "slip", playerId: s.meId, round: round.round, ...shareSlip(best) };
};
