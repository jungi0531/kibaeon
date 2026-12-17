/**
 * 1:1 대결 상태 머신 (lobby → countdown → playing → finished → lobby ...).
 * 순수 리듀서: 실시간 어댑터에서 온 presence·이벤트와 시간(tick)을 넣으면 다음 상태를 돌려준다.
 * 내가 보낸 이벤트도 같은 리듀서에 넣는다(broadcast 는 self:false 이므로 로컬에서 직접 반영).
 */
import {
  COUNTDOWN_MS,
  FINISH_GRACE_MS,
  RECONNECT_GRACE_MS,
  ROOM_CAPACITY,
  type DuelEvent,
  type PresenceMeta,
} from "./protocol";

export type Phase = "lobby" | "countdown" | "playing" | "finished";

export interface RosterEntry {
  playerId: string;
  nickname: string;
  joinedAt: number;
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
  /** 나가서 진 사람(부전승 처리) */
  forfeitBy: string | null;
  rematchBy: string[];
}

export type DuelAction =
  | { type: "presence"; members: PresenceMeta[]; now: number }
  | { type: "event"; event: DuelEvent; now: number }
  | { type: "setReady"; ready: boolean }
  | { type: "tick"; now: number };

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
  rematchBy: [],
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
  inMatch(s) ? s.roster : s.members.slice(0, ROOM_CAPACITY).map(({ playerId, nickname, joinedAt }) => ({ playerId, nickname, joinedAt }));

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

/** 카운트다운 남은 초(3,2,1). 끝났으면 0 */
export const countdownSeconds = (s: DuelState, now: number): number =>
  s.phase === "countdown" && s.startAt !== null ? Math.max(0, Math.ceil((s.startAt - now) / 1000)) : 0;

/** 원격 start 의 시작 시각을 내 시계로 보정: 남은 시간을 [COUNTDOWN_MS-1000, COUNTDOWN_MS] 로 제한 */
export const localStartAt = (remoteStartAt: number, now: number): number =>
  now + Math.min(COUNTDOWN_MS, Math.max(COUNTDOWN_MS - 1000, remoteStartAt - now));

// ---------------------------------------------------------------------------
// 리듀서

const backToLobby = (s: DuelState): DuelState => ({
  ...s,
  phase: "lobby",
  round: s.round + 1,
  myReady: false,
  sentenceId: null,
  startAt: null,
  startedBy: null,
  roster: [],
  progress: {},
  results: {},
  finishDeadline: null,
  opponentGoneSince: null,
  forfeitBy: null,
  rematchBy: [],
});

const finishMatch = (s: DuelState, forfeitBy: string | null = null): DuelState => ({
  ...s,
  phase: "finished",
  forfeitBy: s.forfeitBy ?? forfeitBy,
  finishDeadline: null,
  opponentGoneSince: null,
});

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

  if (s.phase === "countdown" || s.phase === "playing") {
    // 이미 완주한 상대는 나가도 기록대로 판정한다(부전패 아님). 결과 화면은 완주 유예가 끝나면 간다.
    if (s.results[opp.playerId]) return s.opponentGoneSince === null ? s : { ...s, opponentGoneSince: null };
    const meta = memberOf(s, opp.playerId);
    if (meta && meta.joinedAt !== opp.joinedAt) {
      // 새로고침 등으로 새 세션으로 들어옴 → 경기 상태를 잃었으므로 이탈로 처리
      return finishMatch(s, opp.playerId);
    }
    if (!meta) return s.opponentGoneSince === null ? { ...s, opponentGoneSince: now } : s;
    return s.opponentGoneSince === null ? s : { ...s, opponentGoneSince: null };
  }

  // finished: 재대결을 기다리는데 상대가 떠났으면 대기실로
  if (s.rematchBy.includes(s.meId) && !opponentAvailable(s)) return backToLobby(s);
  return s;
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

/** 받아들일 start 인지: 같은 라운드, 두 참가자 모두 포함. 카운트다운 중이면 입장 순이 더 빠른 사람의 것만 */
const acceptsStart = (s: DuelState, event: EventOf<"start">, roster: RosterEntry[]): boolean => {
  if (event.round !== s.round || roster.length !== ROOM_CAPACITY) return false;
  if (!roster.some((r) => r.playerId === event.playerId) || !roster.some((r) => r.playerId === s.meId)) return false;
  if (s.phase === "lobby") return true;
  // 두 사람이 동시에 start 를 보낸 경우: 먼저 들어온 사람의 start 로 통일
  return s.phase === "countdown" && !!s.startedBy && rank(s, event.playerId) < rank(s, s.startedBy);
};

const onStart = (s: DuelState, event: EventOf<"start">, now: number): DuelState => {
  const roster = s.phase === "countdown" ? s.roster : participants(s);
  if (!acceptsStart(s, event, roster)) return s;
  return {
    ...s,
    phase: "countdown",
    myReady: false,
    sentenceId: event.sentenceId,
    startAt: isLocal(s, event) ? event.startAt : localStartAt(event.startAt, now),
    startedBy: event.playerId,
    roster,
    progress: {},
    results: {},
    finishDeadline: null,
    opponentGoneSince: null,
    forfeitBy: null,
    rematchBy: [],
  };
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
  if (next.phase === "finished") return next; // 유예 뒤 늦게 도착한 기록도 보여 준다
  if (next.roster.every((r) => next.results[r.playerId])) return finishMatch(next);
  return next.finishDeadline === null ? { ...next, finishDeadline: now + FINISH_GRACE_MS } : next;
};

const onRematch = (s: DuelState, event: EventOf<"rematch">): DuelState => {
  if (!isMatchEvent(s, event)) return s;
  const local = isLocal(s, event);
  const rematchBy = s.rematchBy.includes(event.playerId) ? s.rematchBy : [...s.rematchBy, event.playerId];
  // 상대가 먼저 결과 화면에 가서 누른 경우: 내가 결과 화면에 갈 때까지 기억만 한다
  if (s.phase !== "finished") return local ? s : { ...s, rematchBy };
  if (local && !opponentAvailable(s)) return backToLobby(s); // 상대가 없으면 혼자 대기실로
  return s.roster.every((r) => rematchBy.includes(r.playerId)) ? backToLobby(s) : { ...s, rematchBy };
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
      return onRematch(s, event);
  }
};

const onTick = (s: DuelState, now: number): DuelState => {
  if (s.phase !== "countdown" && s.phase !== "playing") return s;
  if (s.opponentGoneSince !== null && now - s.opponentGoneSince >= RECONNECT_GRACE_MS) {
    return finishMatch(s, opponentOf(s)?.playerId ?? null);
  }
  if (s.finishDeadline !== null && now >= s.finishDeadline) return finishMatch(s);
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
  }
};
