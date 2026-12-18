/**
 * 대결 상태 머신. 한 번의 대결 = 시리즈(lib/duel/series.ts, 5판 3선승).
 *   lobby → countdown → playing → between(판 결과) → countdown → … → finished(시리즈 결과)
 *   finished → (둘 다 다시 하기) → countdown(새 시리즈) / (대기실로) → lobby
 * 순수 리듀서: 실시간 어댑터에서 온 presence·이벤트와 시간(tick)을 넣으면 다음 상태를 돌려준다.
 * 내가 보낸 이벤트도 같은 리듀서에 넣는다(broadcast 는 self:false 이므로 로컬에서 직접 반영).
 *
 * round 는 이벤트 번호다: 판이 새로 시작할 때마다 1씩 오른다(대기실에서 시작하는 첫 판만 지금 번호 그대로).
 * 그래서 지난 판의 progress·finish 는 번호가 달라 저절로 무시된다.
 */
import { DEFAULT_CHARACTER, type CharacterId } from "@/lib/characters";
import {
  COUNTDOWN_MS,
  FINISH_GRACE_MS,
  RECONNECT_GRACE_MS,
  ROOM_CAPACITY,
  type DuelEvent,
  type PresenceMeta,
} from "./protocol";
import type { SharedSlip } from "./slips";
import { BETWEEN_ROUNDS_MS, REMATCH_TIMEOUT_MS, seriesWinnerId, type RoundRecord } from "./series";

export type Phase = "lobby" | "countdown" | "playing" | "between" | "finished";

export interface RosterEntry {
  playerId: string;
  nickname: string;
  joinedAt: number;
  character?: CharacterId;
}

export interface ProgressInfo {
  typedJamo: number;
  correctJamo: number;
  progress: number;
}

export interface FinishInfo {
  wpm: number;
  accuracy: number;
  timeMs: number;
}

/** 오타 명장면: 이 사람이 마지막으로 보낸(가장 나중 판의) 이번 시리즈 오타 */
export interface PlayerSlip {
  round: number;
  slip: SharedSlip;
}

export interface DuelState {
  meId: string;
  myReady: boolean;
  /** presence 로 본 현재 접속자 (입장 순 정렬) */
  members: PresenceMeta[];
  phase: Phase;
  round: number;
  sentenceId: number | null;
  /** 로컬 시계 기준 시작 시각 */
  startAt: number | null;
  /** 지금 라운드의 start 를 보낸 사람 */
  startedBy: string | null;
  /** 경기 시작 시점에 고정한 두 참가자 */
  roster: RosterEntry[];
  progress: Record<string, ProgressInfo>;
  results: Record<string, FinishInfo>;
  /** 첫 완주 뒤 결과 화면으로 넘어가는 시각 */
  finishDeadline: number | null;
  /** 경기 중 상대가 presence 에서 사라진 시각 */
  opponentGoneSince: number | null;
  /** 나가서 진 사람(시리즈 부전승 처리) */
  forfeitBy: string | null;
  /** 이번 시리즈에서 끝난 판들 */
  rounds: RoundRecord[];
  /** 판 사이: 호스트가 다음 판 start 를 보낼 시각 */
  nextRoundAt: number | null;
  rematchBy: string[];
  /** 내가 다시 하기를 누른 시각 */
  rematchSince: number | null;
  /** 다시 하기를 누르고 REMATCH_TIMEOUT_MS 가 지났는지 */
  rematchTimedOut: boolean;
  /** 오타 명장면(사람별). 새 시리즈마다 비운다. 화면에만 쓰고 저장하지 않는다 */
  slips: Record<string, PlayerSlip>;
}

export type DuelAction =
  | { type: "presence"; members: PresenceMeta[]; now: number }
  | { type: "event"; event: DuelEvent; now: number }
  | { type: "setReady"; ready: boolean }
  | { type: "tick"; now: number }
  /** 결과 화면에서 대기실로(상대가 나갔거나 재대결 시간 초과) */
  | { type: "toLobby" };

export const createDuelState = (meId: string): DuelState => ({
  meId,
  myReady: false,
  members: [],
  phase: "lobby",
  round: 0,
  sentenceId: null,
  startAt: null,
  startedBy: null,
  roster: [],
  progress: {},
  results: {},
  finishDeadline: null,
  opponentGoneSince: null,
  forfeitBy: null,
  rounds: [],
  nextRoundAt: null,
  rematchBy: [],
  rematchSince: null,
  rematchTimedOut: false,
  slips: {},
});

// ---------------------------------------------------------------------------
// 선택자

/** 입장 순(joinedAt) → playerId 순. 같은 playerId 는 먼저 들어온 하나만 */
export const sortMembers = (members: readonly PresenceMeta[]): PresenceMeta[] => {
  const byId = new Map<string, PresenceMeta>();
  for (const m of members) {
    const prev = byId.get(m.playerId);
    if (!prev || m.joinedAt < prev.joinedAt) byId.set(m.playerId, m);
  }
  return [...byId.values()].sort((a, b) => a.joinedAt - b.joinedAt || (a.playerId < b.playerId ? -1 : 1));
};

const inMatch = (s: DuelState) => s.phase !== "lobby" && s.roster.length === ROOM_CAPACITY;

/** 참가자 두 명. 경기 중엔 시작 때 고정한 명단, 대기실에선 먼저 들어온 두 명 */
export const participants = (s: DuelState): RosterEntry[] =>
  inMatch(s)
    ? s.roster
    : s.members
        .slice(0, ROOM_CAPACITY)
        .map(({ playerId, nickname, joinedAt, character }) => (character ? { playerId, nickname, joinedAt, character } : { playerId, nickname, joinedAt }));

export type RoomStatus = "connecting" | "full" | "joined";

export const roomStatus = (s: DuelState): RoomStatus => {
  if (inMatch(s) && s.roster.some((r) => r.playerId === s.meId)) return "joined";
  const index = s.members.findIndex((m) => m.playerId === s.meId);
  if (index < 0) return "connecting";
  return index < ROOM_CAPACITY ? "joined" : "full";
};

/** 호스트 = 참가자 중 먼저 들어온 사람. 호스트가 나가면 자동으로 남은 사람 */
export const hostId = (s: DuelState): string | null => participants(s)[0]?.playerId ?? null;

export const opponentOf = (s: DuelState): RosterEntry | null =>
  participants(s).find((p) => p.playerId !== s.meId) ?? null;

const memberOf = (s: DuelState, playerId: string) => s.members.find((m) => m.playerId === playerId);

/** 같은 세션(joinedAt 동일)으로 접속해 있는지. 새로고침해 다시 들어오면 다른 세션이다 */
const isPresentSession = (s: DuelState, entry: RosterEntry) =>
  s.members.some((m) => m.playerId === entry.playerId && m.joinedAt === entry.joinedAt);

/** 재대결 상대가 남아 있는지 */
export const opponentAvailable = (s: DuelState): boolean => {
  const opp = opponentOf(s);
  return !!opp && s.forfeitBy === null && isPresentSession(s, opp);
};

/** 상대가 이 라운드에 준비했는지 */
export const isOpponentReady = (s: DuelState): boolean => {
  const opp = opponentOf(s);
  const meta = opp && memberOf(s, opp.playerId);
  return !!meta && meta.ready && meta.round === s.round;
};

/** 호스트가 start 를 보내야 하는 상태인지 */
export const shouldHostStart = (s: DuelState): boolean =>
  s.phase === "lobby" &&
  roomStatus(s) === "joined" &&
  hostId(s) === s.meId &&
  participants(s).length === ROOM_CAPACITY &&
  s.myReady &&
  isOpponentReady(s);

const allRematched = (s: DuelState) => s.roster.length > 0 && s.roster.every((r) => s.rematchBy.includes(r.playerId));

/** 경기 중(판 사이 포함) 상대가 같은 세션으로 붙어 있는지 */
const opponentConnected = (s: DuelState): boolean => {
  const opp = opponentOf(s);
  return !!opp && isPresentSession(s, opp);
};

/**
 * 호스트인 내가 지금 보내야 하는 start 의 라운드 번호(아니면 null).
 * 대기실: 둘 다 준비 → 지금 번호. 판 사이: 다음 판. 시리즈 결과: 둘 다 다시 하기 → 새 시리즈 첫 판.
 */
export const hostStartRound = (s: DuelState): number | null => {
  if (shouldHostStart(s)) return s.round;
  if (hostId(s) !== s.meId || !opponentConnected(s)) return null;
  if (s.phase === "between" && s.opponentGoneSince === null) return s.round + 1;
  if (s.phase === "finished" && s.forfeitBy === null && allRematched(s)) return s.round + 1;
  return null;
};

/** 대기실에서 둘 다 준비한 뒤 start 까지 잠깐 기다리는 시간(그 사이 취소하면 보내지 않음) */
export const LOBBY_START_DELAY_MS = 400;

/** start 를 보내기까지 기다릴 시간 */
export const hostStartDelay = (s: DuelState, now: number): number => {
  if (s.phase === "lobby") return LOBBY_START_DELAY_MS;
  if (s.phase === "between" && s.nextRoundAt !== null) return Math.max(0, s.nextRoundAt - now);
  return 0;
};

/** 이 사람의 캐릭터: 지금 presence → 경기 명단 → 기본값 */
export const characterOf = (s: DuelState, playerId: string): CharacterId =>
  memberOf(s, playerId)?.character ?? s.roster.find((r) => r.playerId === playerId)?.character ?? DEFAULT_CHARACTER;

export type Outcome =
  | { kind: "win"; winnerId: string; byForfeit: boolean }
  | { kind: "draw" }
  | { kind: "none" };

/**
 * 승자 판정: 나간 사람이 있으면 남은 사람의 부전승.
 * 아니면 완주한 사람 중 걸린 시간(timeMs)이 가장 짧은 사람. 같으면 무승부.
 */
export const outcome = (s: DuelState): Outcome => {
  if (s.forfeitBy) {
    const winner = s.roster.find((r) => r.playerId !== s.forfeitBy);
    return winner ? { kind: "win", winnerId: winner.playerId, byForfeit: true } : { kind: "none" };
  }
  const finished = Object.entries(s.results).sort(([, a], [, b]) => a.timeMs - b.timeMs);
  if (finished.length === 0) return { kind: "none" };
  if (finished.length > 1 && finished[0][1].timeMs === finished[1][1].timeMs) return { kind: "draw" };
  return { kind: "win", winnerId: finished[0][0], byForfeit: false };
};

export type SeriesOutcome = { kind: "win"; winnerId: string; byForfeit: boolean } | { kind: "none" };

/** 시리즈 결과: 판 사이에 나간 사람이 있으면 남은 사람의 부전승, 아니면 먼저 선승한 사람 */
export const seriesOutcome = (s: DuelState): SeriesOutcome => {
  if (s.forfeitBy) {
    const winner = s.roster.find((r) => r.playerId !== s.forfeitBy);
    return winner ? { kind: "win", winnerId: winner.playerId, byForfeit: true } : { kind: "none" };
  }
  const winnerId = seriesWinnerId(s.rounds);
  if (winnerId === null) return { kind: "none" };
  return { kind: "win", winnerId, byForfeit: s.rounds.some((r) => r.byForfeit) };
};

/** 카운트다운 남은 초(3,2,1). 끝났으면 0 */
export const countdownSeconds = (s: DuelState, now: number): number =>
  s.phase === "countdown" && s.startAt !== null ? Math.max(0, Math.ceil((s.startAt - now) / 1000)) : 0;

/** 원격 start 의 시작 시각을 내 시계로 보정: 남은 시간을 [COUNTDOWN_MS-1000, COUNTDOWN_MS] 로 제한 */
export const localStartAt = (remoteStartAt: number, now: number): number =>
  now + Math.min(COUNTDOWN_MS, Math.max(COUNTDOWN_MS - 1000, remoteStartAt - now));

// ---------------------------------------------------------------------------
// 리듀서

type RoundFields = Pick<DuelState, "progress" | "results" | "finishDeadline" | "opponentGoneSince" | "nextRoundAt">;
type SeriesFields = Pick<DuelState, "forfeitBy" | "rounds" | "rematchBy" | "rematchSince" | "rematchTimedOut" | "slips">;

const freshRound = (): RoundFields => ({ progress: {}, results: {}, finishDeadline: null, opponentGoneSince: null, nextRoundAt: null });
const freshSeries = (): SeriesFields => ({ forfeitBy: null, rounds: [], rematchBy: [], rematchSince: null, rematchTimedOut: false, slips: {} });

const backToLobby = (s: DuelState): DuelState => ({
  ...s,
  ...freshRound(),
  ...freshSeries(),
  phase: "lobby",
  round: s.round + 1,
  myReady: false,
  sentenceId: null,
  startAt: null,
  startedBy: null,
  roster: [],
});

/** 판 사이에 상대가 나가 시리즈를 끝낸다(새 판 기록은 없음) */
const forfeitSeries = (s: DuelState, forfeitBy: string | null): DuelState => ({
  ...s,
  phase: "finished",
  forfeitBy: s.forfeitBy ?? forfeitBy,
  finishDeadline: null,
  opponentGoneSince: null,
  nextRoundAt: null,
});

/**
 * 진행 중인 판을 닫는다: 판 기록을 남기고, 시리즈가 끝났으면 finished, 아니면 between.
 * forfeitBy 가 있으면 그 사람의 부전패(시리즈 전체).
 */
const closeRound = (prev: DuelState, now: number, forfeitBy: string | null = null): DuelState => {
  const s: DuelState = { ...prev, forfeitBy: prev.forfeitBy ?? forfeitBy, finishDeadline: null };
  const result = outcome(s);
  const record: RoundRecord = {
    round: s.round,
    sentenceId: s.sentenceId ?? 0,
    winnerId: result.kind === "win" ? result.winnerId : null,
    byForfeit: result.kind === "win" && result.byForfeit,
    results: s.results,
  };
  const rounds = [...s.rounds, record];
  if (s.forfeitBy || seriesWinnerId(rounds) !== null) {
    return { ...s, rounds, phase: "finished", opponentGoneSince: null, nextRoundAt: null };
  }
  // 완주하고 나간 상대는 판 동안엔 기다리지 않았으므로, 판 사이부터 재접속 대기를 센다
  const gone = opponentConnected(s) ? null : (s.opponentGoneSince ?? now);
  return { ...s, rounds, phase: "between", opponentGoneSince: gone, nextRoundAt: now + BETWEEN_ROUNDS_MS };
};

const inRound = (s: DuelState) => s.phase === "countdown" || s.phase === "playing";

const rank = (s: DuelState, playerId: string) => {
  const i = s.members.findIndex((m) => m.playerId === playerId);
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
};

const onPresence = (prev: DuelState, members: PresenceMeta[], now: number): DuelState => {
  let s: DuelState = { ...prev, members: sortMembers(members) };

  if (s.phase === "lobby") {
    // 늦게 들어온 사람은 상대의 라운드 번호를 따라간다
    const maxRound = Math.max(s.round, ...participants(s).map((p) => memberOf(s, p.playerId)?.round ?? 0));
    if (maxRound > s.round) s = { ...s, round: maxRound };
    return s;
  }

  const opp = opponentOf(s);
  if (!opp) return s;

  // finished: 상대가 떠나도 결과 화면에 남아 알린다(대기실로는 직접 간다)
  if (s.phase === "finished") return s;

  // 이미 완주한 상대는 판 동안 나가도 기록대로 판정한다(부전패 아님). 판이 끝나면 판 사이에서 기다린다.
  if (inRound(s) && s.results[opp.playerId]) return s.opponentGoneSince === null ? s : { ...s, opponentGoneSince: null };
  const meta = memberOf(s, opp.playerId);
  if (meta && meta.joinedAt !== opp.joinedAt) {
    // 새로고침 등으로 새 세션으로 들어옴 → 경기 상태를 잃었으므로 이탈로 처리
    return inRound(s) ? closeRound(s, now, opp.playerId) : forfeitSeries(s, opp.playerId);
  }
  if (!meta) return s.opponentGoneSince === null ? { ...s, opponentGoneSince: now } : s;
  return s.opponentGoneSince === null ? s : { ...s, opponentGoneSince: null };
};

type EventOf<T extends DuelEvent["type"]> = Extract<DuelEvent, { type: T }>;

const isLocal = (s: DuelState, event: DuelEvent) => event.playerId === s.meId;
const inRoster = (s: DuelState, playerId: string) => s.roster.some((r) => r.playerId === playerId);
/** 이번 라운드 경기 명단에 있는 사람이 보낸, 대기실 밖의 이벤트인지 */
const isMatchEvent = (s: DuelState, event: DuelEvent) =>
  event.round === s.round && s.phase !== "lobby" && inRoster(s, event.playerId);

const onReady = (s: DuelState, event: EventOf<"ready">): DuelState => {
  if (isLocal(s, event)) return s;
  return {
    ...s,
    members: s.members.map((m) =>
      m.playerId === event.playerId && event.round >= m.round ? { ...m, ready: event.ready, round: event.round } : m,
    ),
  };
};

/** 대기실의 첫 start 인지: 같은 라운드, 두 참가자 모두 포함. 카운트다운 중이면 입장 순이 더 빠른 사람의 것만 */
const acceptsLobbyStart = (s: DuelState, event: EventOf<"start">, roster: RosterEntry[]): boolean => {
  if (event.round !== s.round || roster.length !== ROOM_CAPACITY) return false;
  if (!roster.some((r) => r.playerId === event.playerId) || !roster.some((r) => r.playerId === s.meId)) return false;
  if (s.phase === "lobby") return true;
  // 두 사람이 동시에 start 를 보낸 경우: 먼저 들어온 사람의 start 로 통일
  return s.phase === "countdown" && !!s.startedBy && rank(s, event.playerId) < rank(s, s.startedBy);
};

const beginRound = (s: DuelState, event: EventOf<"start">, now: number, roster: RosterEntry[]): DuelState => ({
  ...s,
  ...freshRound(),
  phase: "countdown",
  round: event.round,
  myReady: false,
  sentenceId: event.sentenceId,
  startAt: isLocal(s, event) ? event.startAt : localStartAt(event.startAt, now),
  startedBy: event.playerId,
  roster,
});

/** 시리즈 안의 다음 판(또는 재대결 첫 판) start: 고정 명단의 호스트가 보낸, 바로 다음 번호만 */
const onNextStart = (s: DuelState, event: EventOf<"start">, now: number): DuelState => {
  if (event.round !== s.round + 1 || event.playerId !== s.roster[0]?.playerId) return s;
  if (s.phase === "finished") {
    return s.forfeitBy === null && allRematched(s) ? beginRound({ ...s, ...freshSeries() }, event, now, s.roster) : s;
  }
  // 내가 아직 이 판의 완주 유예 중이면(호스트가 먼저 판 사이를 지나왔다) 이 판을 먼저 닫는다
  const closed = s.phase === "playing" ? closeRound(s, now) : s;
  return closed.phase === "between" ? beginRound(closed, event, now, closed.roster) : closed;
};

const onStart = (s: DuelState, event: EventOf<"start">, now: number): DuelState => {
  if (s.phase === "lobby" || (s.phase === "countdown" && event.round === s.round)) {
    const roster = s.phase === "countdown" ? s.roster : participants(s);
    if (!acceptsLobbyStart(s, event, roster)) return s;
    // 같은 번호의 start 가 카운트다운 중 또 오면(동시 start) 시리즈 기록은 그대로 두고 문장·시각만 바꾼다
    return beginRound(s.phase === "lobby" ? { ...s, ...freshSeries() } : s, event, now, roster);
  }
  if (!inMatch(s)) return s;
  return onNextStart(s, event, now);
};

const onProgress = (s: DuelState, event: EventOf<"progress">): DuelState => {
  if (!isMatchEvent(s, event) || s.results[event.playerId]) return s;
  const { typedJamo, correctJamo, progress } = event;
  return { ...s, progress: { ...s.progress, [event.playerId]: { typedJamo, correctJamo, progress } } };
};

const recordFinish = (s: DuelState, event: EventOf<"finish">): DuelState => {
  const { wpm, accuracy, timeMs } = event;
  const prev = s.progress[event.playerId];
  return {
    ...s,
    results: { ...s.results, [event.playerId]: { wpm, accuracy, timeMs } },
    progress: {
      ...s.progress,
      [event.playerId]: { typedJamo: prev?.typedJamo ?? 0, correctJamo: prev?.correctJamo ?? 0, progress: 1 },
    },
  };
};

const onFinish = (s: DuelState, event: EventOf<"finish">, now: number): DuelState => {
  if (!isMatchEvent(s, event) || s.results[event.playerId] || s.forfeitBy) return s;
  const next = recordFinish(s, event);
  // 판이 닫힌 뒤 늦게 도착한 기록은 보여 주기만 한다(판 승자는 닫을 때 정해졌다)
  if (!inRound(next)) return next;
  if (next.roster.every((r) => next.results[r.playerId])) return closeRound(next, now);
  return next.finishDeadline === null ? { ...next, finishDeadline: now + FINISH_GRACE_MS } : next;
};

/** 다시 하기: 둘 다 누르면 호스트가 바로 새 시리즈 start 를 보낸다(hostStartRound) */
const onRematch = (s: DuelState, event: EventOf<"rematch">, now: number): DuelState => {
  if (!isMatchEvent(s, event)) return s;
  const local = isLocal(s, event);
  const rematchBy = s.rematchBy.includes(event.playerId) ? s.rematchBy : [...s.rematchBy, event.playerId];
  // 상대가 먼저 결과 화면에 가서 누른 경우: 내가 결과 화면에 갈 때까지 기억만 한다
  if (s.phase !== "finished") return local ? s : { ...s, rematchBy };
  if (local && !opponentAvailable(s)) return backToLobby(s); // 상대가 없으면 혼자 대기실로
  return local && s.rematchSince === null ? { ...s, rematchBy, rematchSince: now } : { ...s, rematchBy };
};

/** 이번 시리즈 첫 판의 번호 */
const seriesFirstRound = (s: DuelState): number => s.rounds[0]?.round ?? s.round;

/**
 * 오타 명장면: 이번 시리즈의 이미 시작된 판 번호만, 사람마다 더 나중 판의 것으로 바꾼다.
 * (지난 시리즈의 늦은 이벤트·아직 없는 판 번호는 무시)
 */
const onSlip = (s: DuelState, event: EventOf<"slip">): DuelState => {
  if (s.phase === "lobby" || !inRoster(s, event.playerId)) return s;
  if (event.round > s.round || event.round < seriesFirstRound(s)) return s;
  const prev = s.slips[event.playerId];
  if (prev && prev.round > event.round) return s;
  const slip: SharedSlip =
    event.kind === "none"
      ? { kind: "none" }
      : event.converted === undefined
        ? { kind: event.kind, typed: event.typed, expected: event.expected }
        : { kind: event.kind, typed: event.typed, expected: event.expected, converted: event.converted };
  return { ...s, slips: { ...s.slips, [event.playerId]: { round: event.round, slip } } };
};

const onEvent = (s: DuelState, event: DuelEvent, now: number): DuelState => {
  if (!isLocal(s, event) && !memberOf(s, event.playerId)) return s; // 모르는 사람
  switch (event.type) {
    case "ready":
      return onReady(s, event);
    case "start":
      return onStart(s, event, now);
    case "progress":
      return onProgress(s, event);
    case "finish":
      return onFinish(s, event, now);
    case "rematch":
      return onRematch(s, event, now);
    case "slip":
      return onSlip(s, event);
  }
};

const onTick = (s: DuelState, now: number): DuelState => {
  if (s.phase === "lobby") return s;
  if (s.phase === "finished") {
    const expired = s.rematchSince !== null && !s.rematchTimedOut && now - s.rematchSince >= REMATCH_TIMEOUT_MS;
    return expired ? { ...s, rematchTimedOut: true } : s;
  }
  if (s.opponentGoneSince !== null && now - s.opponentGoneSince >= RECONNECT_GRACE_MS) {
    const leaver = opponentOf(s)?.playerId ?? null;
    return inRound(s) ? closeRound(s, now, leaver) : forfeitSeries(s, leaver);
  }
  if (s.phase === "between") return s;
  if (s.finishDeadline !== null && now >= s.finishDeadline) return closeRound(s, now);
  if (s.phase === "countdown" && s.startAt !== null && now >= s.startAt) return { ...s, phase: "playing" };
  return s;
};

export const duelReducer = (s: DuelState, action: DuelAction): DuelState => {
  switch (action.type) {
    case "presence":
      return onPresence(s, action.members, action.now);
    case "event":
      return onEvent(s, action.event, action.now);
    case "setReady":
      return s.phase === "lobby" ? { ...s, myReady: action.ready } : s;
    case "tick":
      return onTick(s, action.now);
    case "toLobby":
      return s.phase === "finished" ? backToLobby(s) : s;
  }
};
