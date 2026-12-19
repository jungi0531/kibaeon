/**
 * 사자성어 단어 퀴즈전 순수 게임 엔진.
 * 방장 시계 단일 판정(host-authoritative)으로 동작하며 React·네트워크에 의존하지 않는다.
 */
import type { CharacterId } from "@/lib/characters";
import { stripUnsafeChars } from "@/lib/duel/slips";
import { IDIOMS } from "@/lib/words/idioms";
import { scoreForAnswer } from "./chosung";
import {
  COUNTDOWN_MS,
  MIN_MISSED_REMATCH,
  QUESTION_MS,
  QUIZ_MAX_PLAYERS,
  QUIZ_MIN_ACTIVE_PLAYERS,
  REVEAL_SOLVED_MS,
  REVEAL_TIMEOUT_MS,
  WRONG_MAX_CHARS,
} from "./config";

export {
  COUNTDOWN_MS,
  MIN_MISSED_REMATCH,
  QUESTION_MS,
  QUIZ_MAX_PLAYERS,
  QUIZ_MIN_ACTIVE_PLAYERS,
  REVEAL_SOLVED_MS,
  REVEAL_TIMEOUT_MS,
};

export type Rng = () => number;

export interface QuizRosterEntry {
  id: string;
  nickname: string;
  character: CharacterId;
}

export interface QuizPlayer {
  id: string;
  nickname: string;
  character: CharacterId;
  score: number;
  noHintCount: number;
  correctCount: number;
  totalCorrectElapsedMs: number;
  wrongCount: number;
  left: boolean;
}

export interface QuizQuestion {
  index: number;
  word: string;
  meaning: string;
}

export interface QuizQuestionRecord {
  index: number;
  word: string;
  meaning: string;
  /** 정답자 playerId, 시간 초과면 null */
  solvedBy: string | null;
  points: 0 | 1 | 2;
  elapsedMs: number | null;
  solvedAt: number | null;
}

export type QuizPhase = "countdown" | "question" | "reveal" | "finished";
export type QuizMode = "normal" | "missed";

export interface QuizGame {
  game: number;
  version: number;
  hostId: string;
  mode: QuizMode;
  totalQuestions: number;
  questions: readonly QuizQuestion[];
  players: readonly QuizPlayer[];
  /** 카운트다운 종료(첫 문제 시작) 시각(방장 시계) */
  startedAt: number;
  phase: QuizPhase;
  questionIndex: number;
  questionStartedAt: number;
  revealStartedAt: number | null;
  revealDurationMs: number;
  records: readonly QuizQuestionRecord[];
  endedAt: number | null;
}

const shuffle = <T>(items: readonly T[], rng: Rng): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
};

/** 288개 사자성어 풀에서 중복 없이 count개 선택. 직전 판 출제 단어(excludeWords)는 우선 제외 */
export const pickQuizQuestions = (
  count: number,
  excludeWords: readonly string[] = [],
  rng: Rng = Math.random,
): QuizQuestion[] => {
  const excluded = new Set(excludeWords);
  const fresh = shuffle(
    IDIOMS.filter((entry) => !excluded.has(entry.word)),
    rng,
  );
  const fallback = shuffle(
    IDIOMS.filter((entry) => excluded.has(entry.word)),
    rng,
  );
  const picked = [...fresh, ...fallback].slice(0, Math.max(1, Math.min(count, IDIOMS.length)));
  return picked.map((entry, index) => ({
    index,
    word: entry.word,
    meaning: entry.meaning,
  }));
};

export const createQuizGame = (opts: {
  game: number;
  hostId: string;
  roster: readonly QuizRosterEntry[];
  questions: readonly QuizQuestion[];
  now: number;
  mode?: QuizMode;
}): QuizGame => {
  const startedAt = opts.now + COUNTDOWN_MS;
  const reindexed = opts.questions.map((q, index) => ({ index, word: q.word, meaning: q.meaning }));
  return {
    game: opts.game,
    version: 1,
    hostId: opts.hostId,
    mode: opts.mode ?? "normal",
    totalQuestions: reindexed.length,
    questions: reindexed,
    players: opts.roster.slice(0, QUIZ_MAX_PLAYERS).map((r) => ({
      id: r.id,
      nickname: r.nickname,
      character: r.character,
      score: 0,
      noHintCount: 0,
      correctCount: 0,
      totalCorrectElapsedMs: 0,
      wrongCount: 0,
      left: false,
    })),
    startedAt,
    phase: "countdown",
    questionIndex: 0,
    questionStartedAt: startedAt,
    revealStartedAt: null,
    revealDurationMs: REVEAL_SOLVED_MS,
    records: [],
    endedAt: null,
  };
};

export const normalizeGuess = (raw: string): string => stripUnsafeChars(raw).trim();

/** 말풍선 표시용 말줄임(9자 초과 시 …) */
export const truncateWrongText = (raw: string): string => {
  const clean = normalizeGuess(raw).replace(/\s+/g, " ");
  const chars = Array.from(clean);
  if (chars.length <= WRONG_MAX_CHARS) return clean;
  return chars.slice(0, WRONG_MAX_CHARS).join("") + "…";
};

export type SubmitAnswerResult =
  | { kind: "correct"; game: QuizGame; points: 1 | 2; elapsedMs: number }
  | { kind: "wrong"; game: QuizGame; displayText: string }
  | { kind: "ignored" };

/** 방장이 참가자의 Enter 제출을 판정 */
export const submitAnswer = (
  game: QuizGame,
  input: { playerId: string; questionIndex: number; text: string },
  now: number,
): SubmitAnswerResult => {
  if (game.phase !== "question") return { kind: "ignored" };
  // 방장 타이머가 조금 늦어 아직 reveal 로 안 넘어갔어도, 제한 시간(15초)이 지난 답은 받지 않는다
  if (now >= game.questionStartedAt + QUESTION_MS) return { kind: "ignored" };
  if (input.questionIndex !== game.questionIndex) return { kind: "ignored" };

  const player = game.players.find((p) => p.id === input.playerId);
  if (!player || player.left) return { kind: "ignored" };

  const guess = normalizeGuess(input.text);
  if (!guess) return { kind: "ignored" };

  const current = game.questions[game.questionIndex];
  if (!current) return { kind: "ignored" };

  if (guess === current.word) {
    const elapsedMs = Math.max(0, Math.min(QUESTION_MS, now - game.questionStartedAt));
    const points = scoreForAnswer(elapsedMs);
    const record: QuizQuestionRecord = {
      index: current.index,
      word: current.word,
      meaning: current.meaning,
      solvedBy: player.id,
      points,
      elapsedMs,
      solvedAt: now,
    };
    const players = game.players.map((p) =>
      p.id === player.id
        ? {
            ...p,
            score: p.score + points,
            noHintCount: p.noHintCount + (points === 2 ? 1 : 0),
            correctCount: p.correctCount + 1,
            totalCorrectElapsedMs: p.totalCorrectElapsedMs + elapsedMs,
          }
        : p,
    );
    return {
      kind: "correct",
      points,
      elapsedMs,
      game: {
        ...game,
        version: game.version + 1,
        players,
        phase: "reveal",
        revealStartedAt: now,
        revealDurationMs: REVEAL_SOLVED_MS,
        records: [...game.records, record],
      },
    };
  }

  const players = game.players.map((p) => (p.id === player.id ? { ...p, wrongCount: p.wrongCount + 1 } : p));
  return {
    kind: "wrong",
    displayText: truncateWrongText(guess),
    game: {
      ...game,
      players,
    },
  };
};

/** 시간 경과에 따른 상태 전이(방장 타이머용, 순수) */
export const advanceQuizGame = (game: QuizGame, now: number): QuizGame => {
  let cur = game;
  for (let guard = 0; guard < 4; guard += 1) {
    if (cur.phase === "finished") return cur;

    if (cur.phase === "countdown") {
      if (now < cur.startedAt) return cur;
      cur = {
        ...cur,
        version: cur.version + 1,
        phase: "question",
        questionIndex: 0,
        questionStartedAt: cur.startedAt,
      };
      continue;
    }

    if (cur.phase === "question") {
      const deadline = cur.questionStartedAt + QUESTION_MS;
      if (now < deadline) return cur;
      const current = cur.questions[cur.questionIndex];
      const record: QuizQuestionRecord = {
        index: current.index,
        word: current.word,
        meaning: current.meaning,
        solvedBy: null,
        points: 0,
        elapsedMs: null,
        solvedAt: null,
      };
      cur = {
        ...cur,
        version: cur.version + 1,
        phase: "reveal",
        revealStartedAt: deadline,
        revealDurationMs: REVEAL_TIMEOUT_MS,
        records: [...cur.records, record],
      };
      continue;
    }

    if (cur.phase === "reveal") {
      const revealStart = cur.revealStartedAt ?? now;
      const revealEnd = revealStart + cur.revealDurationMs;
      if (now < revealEnd) return cur;
      const nextIndex = cur.questionIndex + 1;
      if (nextIndex >= cur.questions.length) {
        return {
          ...cur,
          version: cur.version + 1,
          phase: "finished",
          endedAt: revealEnd,
        };
      }
      cur = {
        ...cur,
        version: cur.version + 1,
        phase: "question",
        questionIndex: nextIndex,
        questionStartedAt: revealEnd,
        revealStartedAt: null,
      };
      continue;
    }
  }
  return cur;
};

/** 다음 상태 전이까지 남은 시간(ms). 종료 상태면 null */
export const nextTransitionDelayMs = (game: QuizGame, now: number): number | null => {
  if (game.phase === "finished") return null;
  if (game.phase === "countdown") return Math.max(0, game.startedAt - now);
  if (game.phase === "question") return Math.max(0, game.questionStartedAt + QUESTION_MS - now);
  const start = game.revealStartedAt ?? now;
  return Math.max(0, start + game.revealDurationMs - now);
};

/**
 * 혼자 판 여부: 시작 시점 로스터가 1명. 로스터에서 바로 나오므로 프로토콜에 새 필드가 필요 없다
 * (구버전 클라이언트도 같은 판정을 할 수 있다).
 */
export const isSoloQuizGame = (game: Pick<QuizGame, "players">): boolean => game.players.length === 1;

/**
 * 장시간 이탈한 비방장 참가자를 left 처리하고, 여럿이 시작한 판에서 남은 인원이 2명 미만이면 경기 종료.
 * 혼자 시작한 판은 이탈 종료 규칙을 적용하지 않는다.
 */
export const dropQuizLeavers = (game: QuizGame, absentIds: ReadonlySet<string>, now: number): QuizGame => {
  if (game.phase === "finished" || absentIds.size === 0) return game;
  let changed = false;
  const players = game.players.map((p) => {
    if (p.id === game.hostId || p.left || !absentIds.has(p.id)) return p;
    changed = true;
    return { ...p, left: true };
  });
  if (!changed) return game;
  const activeCount = players.filter((p) => !p.left).length;
  const startedAsMulti = game.players.length >= QUIZ_MIN_ACTIVE_PLAYERS;
  if (startedAsMulti && activeCount < QUIZ_MIN_ACTIVE_PLAYERS) {
    return {
      ...game,
      version: game.version + 1,
      players,
      phase: "finished",
      endedAt: now,
    };
  }
  return {
    ...game,
    version: game.version + 1,
    players,
  };
};

/** 방 전체에서 아무도 못 맞힌(시간 초과) 문제 목록 */
export const missedQuestionsOf = (game: QuizGame): QuizQuestion[] =>
  game.records
    .filter((r) => r.solvedBy === null)
    .map((r, index) => ({ index, word: r.word, meaning: r.meaning }));

/** '못 맞힌 문제만 다시 풀기' 버튼 노출 조건 (3개 이상) */
export const canRematchMissed = (game: QuizGame): boolean => missedQuestionsOf(game).length >= MIN_MISSED_REMATCH;
