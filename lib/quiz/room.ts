/**
 * 사자성어 단어 퀴즈전 방 상태 리듀서(순수).
 * 배터리 쟁탈전 방 패턴(정원 4명, 방장 권위, 이탈 유예, 재전송)을 따르고,
 * 오답 말풍선 방어(350ms 쿨다운·직전 동일 오답 차단·TTL·문제 전환 시 즉시 초기화)를 관리한다.
 */
import { DEFAULT_CHARACTER } from "@/lib/characters";
import type { PresenceMeta } from "@/lib/duel/protocol";
import {
  QUIZ_MAX_PLAYERS,
  QUIZ_MIN_PLAYERS,
  WRONG_COOLDOWN_MS,
  WRONG_TTL_MS,
  type QuizQuestionCount,
} from "./config";
import {
  canRematchMissed,
  createQuizGame,
  missedQuestionsOf,
  pickQuizQuestions,
  type QuizGame,
  type QuizMode,
  type QuizRosterEntry,
  type Rng,
} from "./engine";
import type { QuizEvent, QuizStartEvent } from "./protocol";

export { WRONG_COOLDOWN_MS, WRONG_TTL_MS };

export const HOST_GONE_GRACE_MS = 5_000;
export const PLAYER_GONE_GRACE_MS = 5_000;
export const QUIZ_START_RESEND_INTERVAL_MS = 1_000;
export const QUIZ_START_RESEND_MAX = 15;

export interface WrongBubble {
  text: string;
  questionIndex: number;
  at: number;
  seq: number;
}

export interface QuizRoomState {
  meId: string;
  members: PresenceMeta[];
  game: QuizGame | null;
  /** 내 시계 - 방장 시계 */
  clockOffset: number;
  /** 플레이어별 현재 표시 중인 오답 말풍선 */
  bubbles: Record<string, WrongBubble>;
  bubbleSeq: number;
  /** 직전 판에 출제된 사자성어 목록(리매치 중복 회피용) */
  lastWords: readonly string[];
  hostAbsentSince: number | null;
  hostLeftGame: number | null;
  rematchAskedBy: readonly string[];
}

export type QuizRoomAction =
  | { type: "presence"; members: PresenceMeta[]; now: number }
  | { type: "event"; event: QuizEvent; now: number }
  | { type: "tick"; now: number };

export const createQuizRoomState = (meId: string): QuizRoomState => ({
  meId,
  members: [],
  game: null,
  clockOffset: 0,
  bubbles: {},
  bubbleSeq: 0,
  lastWords: [],
  hostAbsentSince: null,
  hostLeftGame: null,
  rematchAskedBy: [],
});

const byArrival = (a: PresenceMeta, b: PresenceMeta): number =>
  a.joinedAt - b.joinedAt || (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0);

const sortMembers = (members: readonly PresenceMeta[]): PresenceMeta[] => {
  const seen = new Set<string>();
  return [...members].sort(byArrival).filter((m) => (seen.has(m.playerId) ? false : (seen.add(m.playerId), true)));
};

const activeGame = (s: QuizRoomState): QuizGame | null =>
  s.game && s.game.phase !== "finished" && s.hostLeftGame !== s.game.game ? s.game : null;

export const hostOfQuizRoom = (s: QuizRoomState): string | null =>
  activeGame(s)?.hostId ?? s.members[0]?.playerId ?? null;

export const isQuizRoomHost = (s: QuizRoomState): boolean => hostOfQuizRoom(s) === s.meId;

export type QuizRoomStatus = "connecting" | "joined" | "full";

export const quizRoomStatus = (s: QuizRoomState): QuizRoomStatus => {
  const index = s.members.findIndex((m) => m.playerId === s.meId);
  if (index < 0) return "connecting";
  return index >= QUIZ_MAX_PLAYERS ? "full" : "joined";
};

export const seatedQuizMembers = (s: QuizRoomState): PresenceMeta[] => s.members.slice(0, QUIZ_MAX_PLAYERS);

export const quizRosterOf = (s: QuizRoomState): QuizRosterEntry[] =>
  seatedQuizMembers(s).map((m) => ({
    id: m.playerId,
    nickname: m.nickname,
    character: m.character ?? DEFAULT_CHARACTER,
  }));

export const canStartQuiz = (s: QuizRoomState): boolean =>
  isQuizRoomHost(s) && seatedQuizMembers(s).length >= QUIZ_MIN_PLAYERS && activeGame(s) === null;

export type QuizRoomPhase = "waiting" | "playing" | "finished" | "hostLeft";

export const quizRoomPhase = (s: QuizRoomState): QuizRoomPhase => {
  if (!s.game) return "waiting";
  if (s.hostLeftGame === s.game.game) return "hostLeft";
  if (s.game.phase === "finished") return "finished";
  return "playing";
};

/** 새 게임 상태 수락 여부: 판 번호가 크거나, 같은 판에서 버전이 올라야 함 */
const isNewerGame = (prev: QuizGame | null, next: QuizGame): boolean => {
  if (!prev) return true;
  if (next.game > prev.game) return true;
  if (next.game === prev.game && next.version > prev.version) return true;
  return false;
};

const pruneExpiredBubbles = (bubbles: Record<string, WrongBubble>, now: number): Record<string, WrongBubble> => {
  let changed = false;
  const next: Record<string, WrongBubble> = {};
  for (const [id, b] of Object.entries(bubbles)) {
    if (now - b.at <= WRONG_TTL_MS) {
      next[id] = b;
    } else {
      changed = true;
    }
  }
  return changed ? next : bubbles;
};

const estimateClockOffset = (game: QuizGame, now: number, prevOffset: number): number => {
  const ref =
    game.phase === "reveal" && game.revealStartedAt !== null
      ? game.revealStartedAt
      : game.phase === "question"
        ? game.questionStartedAt
        : game.phase === "finished" && game.endedAt !== null
          ? game.endedAt
          : null;
  if (ref === null) return prevOffset;
  const sample = now - ref;
  // 갑작스런 점프 방지(이미 지난 문제 시작 시각일 수 있으므로 phase 전환 직후만 반영)
  return Math.abs(sample) < 60_000 ? sample : prevOffset;
};

export const quizRoomReducer = (state: QuizRoomState, action: QuizRoomAction): QuizRoomState => {
  if (action.type === "presence") {
    const members = sortMembers(action.members);
    const active = activeGame(state);
    if (!active) return { ...state, members, hostAbsentSince: null };
    const hostPresent = members.some((m) => m.playerId === active.hostId);
    const hostAbsentSince = hostPresent ? null : (state.hostAbsentSince ?? action.now);
    return { ...state, members, hostAbsentSince };
  }

  if (action.type === "tick") {
    let next = state;
    const pruned = pruneExpiredBubbles(next.bubbles, action.now);
    if (pruned !== next.bubbles) next = { ...next, bubbles: pruned };

    const active = activeGame(next);
    if (active && next.hostAbsentSince !== null && action.now - next.hostAbsentSince >= HOST_GONE_GRACE_MS) {
      next = { ...next, hostLeftGame: active.game };
    }
    return next;
  }

  // event
  const { event, now } = action;
  const hostId = hostOfQuizRoom(state);

  if (event.type === "start" || event.type === "state") {
    if (hostId && event.playerId !== hostId && event.game.hostId !== hostId) return state;
    if (!isNewerGame(state.game, event.game)) return state;

    const prevGame = state.game;
    const questionChanged =
      !prevGame ||
      prevGame.game !== event.game.game ||
      prevGame.questionIndex !== event.game.questionIndex ||
      prevGame.phase !== event.game.phase;

    const lastWords =
      event.game.phase === "finished"
        ? event.game.questions.map((q) => q.word)
        : prevGame && prevGame.game !== event.game.game
          ? prevGame.questions.map((q) => q.word)
          : state.lastWords;

    const clockOffset =
      event.game.hostId === state.meId
        ? 0
        : event.type === "start"
          ? now - (event.game.startedAt - 3_000)
          : estimateClockOffset(event.game, now, state.clockOffset);

    return {
      ...state,
      game: event.game,
      clockOffset,
      bubbles: questionChanged ? {} : state.bubbles,
      lastWords,
      hostAbsentSince: null,
      hostLeftGame: state.hostLeftGame === event.game.game ? null : state.hostLeftGame,
      rematchAskedBy: prevGame && prevGame.game !== event.game.game ? [] : state.rematchAskedBy,
    };
  }

  if (event.type === "wrong") {
    if (!state.game || state.game.phase !== "question") return state;
    if (event.game !== state.game.game || event.questionIndex !== state.game.questionIndex) return state;
    if (event.playerId !== state.game.hostId) return state;
    const seq = state.bubbleSeq + 1;
    return {
      ...state,
      bubbleSeq: seq,
      bubbles: {
        ...state.bubbles,
        [event.byId]: {
          text: event.text,
          questionIndex: event.questionIndex,
          at: now,
          seq,
        },
      },
    };
  }

  if (event.type === "rematch") {
    if (!state.game || state.game.phase !== "finished" || event.game !== state.game.game) return state;
    if (state.rematchAskedBy.includes(event.playerId)) return state;
    return { ...state, rematchAskedBy: [...state.rematchAskedBy, event.playerId] };
  }

  return state;
};

/** 오답 말풍선 방어(방장측): 350ms 쿨다운 + 직전 동일 오답 무시 */
export const shouldAcceptWrongGuess = (
  tracker: Map<string, { text: string; at: number }>,
  playerId: string,
  text: string,
  now: number,
): boolean => {
  const prev = tracker.get(playerId);
  if (prev) {
    if (now - prev.at < WRONG_COOLDOWN_MS) return false;
    if (prev.text === text) return false;
  }
  tracker.set(playerId, { text, at: now });
  return true;
};

/** 방장: 새 판(또는 못 맞힌 문제만 다시 풀기) 시작 이벤트 생성 */
export const buildQuizStart = (
  state: QuizRoomState,
  now: number,
  count: QuizQuestionCount,
  mode: QuizMode = "normal",
  rng: Rng = Math.random,
): QuizStartEvent | null => {
  if (!isQuizRoomHost(state)) return null;
  const roster = quizRosterOf(state);
  if (roster.length < QUIZ_MIN_PLAYERS) return null;

  const nextGameNo = (state.game?.game ?? 0) + 1;
  let questions;
  let effectiveMode: QuizMode = mode;

  if (mode === "missed" && state.game && canRematchMissed(state.game)) {
    questions = missedQuestionsOf(state.game);
  } else {
    effectiveMode = "normal";
    const exclude = state.game ? state.game.questions.map((q) => q.word) : state.lastWords;
    questions = pickQuizQuestions(count, exclude, rng);
  }

  const game = createQuizGame({
    game: nextGameNo,
    hostId: state.meId,
    roster,
    questions,
    now,
    mode: effectiveMode,
  });
  return { type: "start", playerId: state.meId, game };
};

/** 참가자 이탈 감시 (배터리와 동일 패턴) */
export interface QuizLeaverWatch {
  game: number;
  absentSince: Map<string, number>;
}

export const stepQuizLeavers = (
  watch: QuizLeaverWatch | null,
  game: QuizGame | null,
  members: readonly PresenceMeta[],
  now: number,
): { watch: QuizLeaverWatch | null; drop: Set<string> } => {
  if (!game || game.phase === "finished") return { watch: null, drop: new Set() };
  const nextWatch: QuizLeaverWatch =
    watch && watch.game === game.game ? { game: game.game, absentSince: new Map(watch.absentSince) } : { game: game.game, absentSince: new Map() };
  const present = new Set(members.map((m) => m.playerId));
  const drop = new Set<string>();

  for (const p of game.players) {
    if (p.id === game.hostId || p.left) {
      nextWatch.absentSince.delete(p.id);
      continue;
    }
    if (present.has(p.id)) {
      nextWatch.absentSince.delete(p.id);
    } else {
      const since = nextWatch.absentSince.get(p.id) ?? now;
      nextWatch.absentSince.set(p.id, since);
      if (now - since >= PLAYER_GONE_GRACE_MS) drop.add(p.id);
    }
  }
  return { watch: nextWatch, drop };
};
