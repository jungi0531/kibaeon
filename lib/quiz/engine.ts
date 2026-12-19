/**
 * 사자성어 단어 퀴즈전 순수 게임 엔진.
 * 방장 시계 단일 판정(host-authoritative)으로 동작하며 React·네트워크에 의존하지 않는다.
 */
import type { CharacterId } from "@/lib/characters";
import { stripUnsafeChars } from "@/lib/duel/slips";
import { idiomByWord, idiomsForPack, type IdiomReadings } from "@/lib/words/idioms";
import { scoreForAnswer, type AnswerScore } from "./chosung";
import {
  COUNTDOWN_MS,
  DEFAULT_QUIZ_PACK,
  MIN_MISSED_REMATCH,
  QUESTION_MS,
  QUIZ_MAX_PLAYERS,
  QUIZ_MIN_ACTIVE_PLAYERS,
  REVEAL_MULTI_MS,
  REVEAL_SKIP_LOCK_MS,
  REVEAL_SOLO_SOLVED_MS,
  WRONG_MAX_CHARS,
  type QuizPack,
} from "./config";

export {
  COUNTDOWN_MS,
  MIN_MISSED_REMATCH,
  QUESTION_MS,
  QUIZ_MAX_PLAYERS,
  QUIZ_MIN_ACTIVE_PLAYERS,
  REVEAL_MULTI_MS,
  REVEAL_SKIP_LOCK_MS,
  REVEAL_SOLO_SOLVED_MS,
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

/** 문제·기록에 함께 싣는 한자·음훈. 목록에 없는 단어면 한자 "" · 음훈 null */
export interface QuizIdiomDetails {
  hanja: string;
  eumhun: IdiomReadings | null;
}

export interface QuizQuestion extends QuizIdiomDetails {
  index: number;
  word: string;
  meaning: string;
}

/** 출제 입력: 번호·한자·음훈은 없으면 채운다 */
export interface QuizQuestionInput {
  index?: number;
  word: string;
  meaning: string;
  hanja?: string;
  eumhun?: IdiomReadings | null;
}

export interface QuizQuestionRecord extends QuizIdiomDetails {
  index: number;
  word: string;
  meaning: string;
  /** 정답자 playerId, 시간 초과면 null */
  solvedBy: string | null;
  points: 0 | AnswerScore;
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
  /** 사자성어 분류 팩(구버전 상태엔 없어서 파서가 "all" 로 채운다) */
  pack: QuizPack;
  totalQuestions: number;
  questions: readonly QuizQuestion[];
  players: readonly QuizPlayer[];
  /** 카운트다운 종료(첫 문제 시작) 시각(방장 시계) */
  startedAt: number;
  phase: QuizPhase;
  questionIndex: number;
  questionStartedAt: number;
  revealStartedAt: number | null;
  /** 정답 공개 자동 진행 시간. 0 이면 자동 진행 없음(혼자 판 시간 초과: 따라 치기) */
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

/** 단어로 한자·음훈을 찾는다. 목록에 없으면 한자 "" · 음훈 null */
export const idiomDetails = (word: string): QuizIdiomDetails => {
  const entry = idiomByWord(word);
  return entry ? { hanja: entry.hanja, eumhun: entry.eumhun } : { hanja: "", eumhun: null };
};

const toQuestion = (input: QuizQuestionInput, index: number): QuizQuestion => {
  const found = input.hanja === undefined || input.eumhun === undefined ? idiomDetails(input.word) : null;
  return {
    index,
    word: input.word,
    meaning: input.meaning,
    hanja: input.hanja ?? found?.hanja ?? "",
    eumhun: input.eumhun === undefined ? (found?.eumhun ?? null) : input.eumhun,
  };
};

/** 고른 팩의 사자성어 풀에서 중복 없이 count개 선택. 직전 판 출제 단어(excludeWords)는 우선 제외 */
export const pickQuizQuestions = (
  count: number,
  excludeWords: readonly string[] = [],
  rng: Rng = Math.random,
  pack: QuizPack = DEFAULT_QUIZ_PACK,
): QuizQuestion[] => {
  const pool = idiomsForPack(pack);
  const excluded = new Set(excludeWords);
  const fresh = shuffle(
    pool.filter((entry) => !excluded.has(entry.word)),
    rng,
  );
  const fallback = shuffle(
    pool.filter((entry) => excluded.has(entry.word)),
    rng,
  );
  const picked = [...fresh, ...fallback].slice(0, Math.max(1, Math.min(count, pool.length)));
  return picked.map((entry, index) =>
    toQuestion({ word: entry.word, meaning: entry.meaning, hanja: entry.hanja, eumhun: entry.eumhun }, index),
  );
};

/**
 * 혼자 판 여부: 시작 시점 로스터가 1명. 로스터에서 바로 나오므로 프로토콜에 새 필드가 필요 없다
 * (구버전 클라이언트도 같은 판정을 할 수 있다).
 */
export const isSoloQuizGame = (game: Pick<QuizGame, "players">): boolean => game.players.length === 1;

/** 정답 공개 자동 진행 시간: 여럿 3초 / 혼자 정답 4초 / 혼자 시간 초과 0(따라 치기) */
export const revealDurationFor = (game: Pick<QuizGame, "players">, solved: boolean): number => {
  if (!isSoloQuizGame(game)) return REVEAL_MULTI_MS;
  return solved ? REVEAL_SOLO_SOLVED_MS : 0;
};

export const createQuizGame = (opts: {
  game: number;
  hostId: string;
  roster: readonly QuizRosterEntry[];
  questions: readonly QuizQuestionInput[];
  now: number;
  mode?: QuizMode;
  pack?: QuizPack;
}): QuizGame => {
  const startedAt = opts.now + COUNTDOWN_MS;
  const reindexed = opts.questions.map(toQuestion);
  return {
    game: opts.game,
    version: 1,
    hostId: opts.hostId,
    mode: opts.mode ?? "normal",
    pack: opts.pack ?? DEFAULT_QUIZ_PACK,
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
    revealDurationMs: REVEAL_MULTI_MS,
    records: [],
    endedAt: null,
  };
};

export const normalizeGuess = (raw: string): string => stripUnsafeChars(raw).trim();

/** 정답 비교용 정규화(normalizeGuess 와 같다) */
export const normalizeAnswer = normalizeGuess;

/** 말풍선 표시용 말줄임(9자 초과 시 …) */
export const truncateWrongText = (raw: string): string => {
  const clean = normalizeGuess(raw).replace(/\s+/g, " ");
  const chars = Array.from(clean);
  if (chars.length <= WRONG_MAX_CHARS) return clean;
  return chars.slice(0, WRONG_MAX_CHARS).join("") + "…";
};

export type SubmitAnswerResult =
  | { kind: "correct"; game: QuizGame; points: AnswerScore; elapsedMs: number }
  | { kind: "wrong"; game: QuizGame; displayText: string }
  | { kind: "ignored" };

/** 방장이 참가자의 Enter 제출을 판정 */
export const submitAnswer = (
  game: QuizGame,
  input: { playerId: string; questionIndex: number; text: string },
  now: number,
): SubmitAnswerResult => {
  if (game.phase !== "question") return { kind: "ignored" };
  // 방장 타이머가 조금 늦어 아직 reveal 로 안 넘어갔어도, 제한 시간(21초)이 지난 답은 받지 않는다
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
      hanja: current.hanja,
      eumhun: current.eumhun,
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
            noHintCount: p.noHintCount + (points === 3 ? 1 : 0),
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
        revealDurationMs: revealDurationFor(game, true),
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
        hanja: current.hanja,
        eumhun: current.eumhun,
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
        revealDurationMs: revealDurationFor(cur, false),
        records: [...cur.records, record],
      };
      continue;
    }

    if (cur.phase === "reveal") {
      if (!isRevealAutoAdvance(cur)) return cur;
      const revealStart = cur.revealStartedAt ?? now;
      const revealEnd = revealStart + cur.revealDurationMs;
      if (now < revealEnd) return cur;
      cur = moveToNextQuestion(cur, revealEnd);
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
  if (!isRevealAutoAdvance(game)) return null;
  const start = game.revealStartedAt ?? now;
  return Math.max(0, start + game.revealDurationMs - now);
};

/** reveal 을 끝내고 다음 문제(또는 결과)로. at = 다음 문제 시작·종료 시각 */
const moveToNextQuestion = (game: QuizGame, at: number): QuizGame => {
  const nextIndex = game.questionIndex + 1;
  if (nextIndex >= game.questions.length) {
    return { ...game, version: game.version + 1, phase: "finished", endedAt: at };
  }
  return {
    ...game,
    version: game.version + 1,
    phase: "question",
    questionIndex: nextIndex,
    questionStartedAt: at,
    revealStartedAt: null,
  };
};

const currentRecordOf = (game: QuizGame): QuizQuestionRecord | undefined => {
  const current = game.questions[game.questionIndex];
  return current ? game.records.find((r) => r.index === current.index) : undefined;
};

/** 혼자 판 시간 초과 reveal: 자동 진행 없이 정답을 한 번 따라 쳐야 넘어간다 */
export const isRevealCopyToContinue = (game: QuizGame): boolean =>
  game.phase === "reveal" && isSoloQuizGame(game) && currentRecordOf(game)?.solvedBy === null;

/** reveal 이 시간이 지나면 저절로 넘어가는지 */
export const isRevealAutoAdvance = (game: QuizGame): boolean => game.phase === "reveal" && !isRevealCopyToContinue(game);

/** 혼자 판 reveal 을 직접 넘길 수 있는지: 공개 후 0.5초 잠금이 지나야 한다 */
export const canSkipReveal = (game: QuizGame, now: number): boolean =>
  isSoloQuizGame(game) &&
  game.phase === "reveal" &&
  game.revealStartedAt !== null &&
  now - game.revealStartedAt >= REVEAL_SKIP_LOCK_MS;

/**
 * 혼자 판 reveal 직접 넘기기(다음 / 그냥 넘어가기 / 결과 보기).
 * expectedQuestionIndex 가 지금 문제와 다르면(이미 넘어감) null — 두 문제를 한꺼번에 건너뛰지 않는다.
 */
export const advanceReveal = (game: QuizGame, now: number, expectedQuestionIndex?: number): QuizGame | null => {
  if (expectedQuestionIndex !== undefined && game.questionIndex !== expectedQuestionIndex) return null;
  if (!canSkipReveal(game, now)) return null;
  return moveToNextQuestion(game, now);
};

export type SubmitCopyResult = { kind: "advanced"; game: QuizGame } | { kind: "wrong" } | { kind: "ignored" };

/** 혼자 판 시간 초과 뒤 정답 따라 치기. 맞으면 바로 다음 문제(점수·기록 그대로), 틀려도 벌점 없음 */
export const submitCopyAnswer = (
  game: QuizGame,
  input: { playerId: string; questionIndex: number; text: string },
  now: number,
): SubmitCopyResult => {
  if (!isRevealCopyToContinue(game) || input.questionIndex !== game.questionIndex) return { kind: "ignored" };
  if (!game.players.some((p) => p.id === input.playerId && !p.left)) return { kind: "ignored" };
  const guess = normalizeAnswer(input.text);
  if (!guess) return { kind: "ignored" };
  const next = advanceReveal(game, now, input.questionIndex);
  if (!next) return { kind: "ignored" };
  const current = game.questions[game.questionIndex];
  if (!current || guess !== normalizeAnswer(current.word)) return { kind: "wrong" };
  return { kind: "advanced", game: next };
};

/** 넘기기 버튼 문구: 마지막 문제 "결과 보기", 따라 치기 중 "그냥 넘어가기", 정답 뒤 "다음" */
export const revealSkipButtonLabel = (game: QuizGame): string => {
  if (game.questionIndex >= game.totalQuestions - 1) return "결과 보기";
  if (isRevealCopyToContinue(game)) return "그냥 넘어가기";
  return "다음";
};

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
    .map((r, index) => ({ index, word: r.word, meaning: r.meaning, hanja: r.hanja, eumhun: r.eumhun }));

/** '못 맞힌 문제만 다시 풀기' 버튼 노출 조건 (3개 이상) */
export const canRematchMissed = (game: QuizGame): boolean => missedQuestionsOf(game).length >= MIN_MISSED_REMATCH;
