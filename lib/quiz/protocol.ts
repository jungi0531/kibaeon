/**
 * 사자성어 단어 퀴즈전 실시간 프로토콜.
 * 채널 이름: quiz:{code}, 브로드캐스트 이벤트: "quiz" (DB 미사용).
 */
import { isCharacterId, type CharacterId } from "@/lib/characters";
import type { HanjaReading, IdiomReadings } from "@/lib/words/idioms";
import { DEFAULT_QUIZ_PACK, isQuizPack, isQuizQuestionCount, type QuizPack, type QuizQuestionCount } from "./config";
import {
  idiomDetails,
  type QuizGame,
  type QuizIdiomDetails,
  type QuizMode,
  type QuizPhase,
  type QuizPlayer,
  type QuizQuestion,
  type QuizQuestionRecord,
} from "./engine";

export const QUIZ_BROADCAST_EVENT = "quiz";

export const quizChannelName = (code: string): string => "quiz:" + code;

/**
 * sentAt: 보낸 순간의 방장 시계(Date.now()). 받는 쪽은 `수신 시각 - sentAt` 으로 시계 차이를 잡는다.
 * 구버전 클라이언트는 sentAt 을 싣지 않을 수 있어 선택 필드로 둔다(새 코드는 항상 싣는다).
 */
export interface QuizStartEvent {
  type: "start";
  playerId: string;
  game: QuizGame;
  sentAt?: number;
}

export interface QuizStateEvent {
  type: "state";
  playerId: string;
  game: QuizGame;
  sentAt?: number;
}

/** 대기실: 방장이 고른 문제 수·사자성어 팩 공유(팩은 구버전 호환을 위해 선택) */
export interface QuizSettingsEvent {
  type: "settings";
  playerId: string;
  count: QuizQuestionCount;
  pack?: QuizPack;
}

export interface QuizGuessEvent {
  type: "guess";
  playerId: string;
  game: number;
  questionIndex: number;
  text: string;
}

export interface QuizWrongEvent {
  type: "wrong";
  playerId: string;
  game: number;
  questionIndex: number;
  byId: string;
  text: string;
  at: number;
}

export interface QuizRematchEvent {
  type: "rematch";
  playerId: string;
  game: number;
  mode?: QuizMode;
}

export interface QuizSyncEvent {
  type: "sync";
  playerId: string;
}

export type QuizEvent =
  | QuizStartEvent
  | QuizStateEvent
  | QuizGuessEvent
  | QuizWrongEvent
  | QuizRematchEvent
  | QuizSyncEvent
  | QuizSettingsEvent;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNonEmptyStr = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;
const isNonNegInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isPosInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1;
const isFiniteNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const parsePhase = (v: unknown): QuizPhase | null =>
  v === "countdown" || v === "question" || v === "reveal" || v === "finished" ? v : null;

const parseMode = (v: unknown): QuizMode | null => (v === "normal" || v === "missed" ? v : null);

const isShortStr = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

const parseReading = (v: unknown): HanjaReading | null =>
  isObj(v) && isShortStr(v.hun, 12) && isShortStr(v.eum, 2) ? { hun: v.hun, eum: v.eum } : null;

const parseReadings = (v: unknown): IdiomReadings | null => {
  if (!Array.isArray(v) || v.length !== 4) return null;
  const [a, b, c, d] = v.map(parseReading);
  return a && b && c && d ? [a, b, c, d] : null;
};

/** 한자·음훈: 실려 온 값이 올바르면 그대로, 없거나 틀리면 단어로 찾아 채운다(구버전 호환) */
const parseIdiomDetails = (v: Record<string, unknown>, word: string): QuizIdiomDetails => {
  const hanja = isShortStr(v.hanja, 8) ? v.hanja : null;
  const eumhun = parseReadings(v.eumhun);
  if (hanja !== null && eumhun !== null) return { hanja, eumhun };
  const found = idiomDetails(word);
  return { hanja: hanja ?? found.hanja, eumhun: eumhun ?? found.eumhun };
};

const parseQuestion = (v: unknown): QuizQuestion | null => {
  if (!isObj(v)) return null;
  if (!isNonNegInt(v.index) || !isNonEmptyStr(v.word) || !isNonEmptyStr(v.meaning)) return null;
  return { index: v.index, word: v.word, meaning: v.meaning, ...parseIdiomDetails(v, v.word) };
};

/** 팩: 없거나 모르는 값이면 기본 팩(URL 해석 lib/quiz/config 와 같게). 팩 하나 때문에 상태 전체를 버리지 않는다 */
const parsePack = (v: unknown): QuizPack => (isQuizPack(v) ? v : DEFAULT_QUIZ_PACK);

const parsePlayer = (v: unknown): QuizPlayer | null => {
  if (!isObj(v)) return null;
  if (!isNonEmptyStr(v.id) || !isNonEmptyStr(v.nickname) || !isCharacterId(v.character)) return null;
  if (
    !isNonNegInt(v.score) ||
    !isNonNegInt(v.noHintCount) ||
    !isNonNegInt(v.correctCount) ||
    !isFiniteNum(v.totalCorrectElapsedMs) ||
    v.totalCorrectElapsedMs < 0 ||
    !isNonNegInt(v.wrongCount) ||
    typeof v.left !== "boolean"
  ) {
    return null;
  }
  return {
    id: v.id,
    nickname: v.nickname,
    character: v.character as CharacterId,
    score: v.score,
    noHintCount: v.noHintCount,
    correctCount: v.correctCount,
    totalCorrectElapsedMs: v.totalCorrectElapsedMs,
    wrongCount: v.wrongCount,
    left: v.left,
  };
};

const parseRecord = (v: unknown): QuizQuestionRecord | null => {
  if (!isObj(v)) return null;
  if (!isNonNegInt(v.index) || !isNonEmptyStr(v.word) || !isNonEmptyStr(v.meaning)) return null;
  const solvedBy = v.solvedBy === null ? null : isNonEmptyStr(v.solvedBy) ? v.solvedBy : undefined;
  if (solvedBy === undefined) return null;
  if (v.points !== 0 && v.points !== 1 && v.points !== 2 && v.points !== 3) return null;
  const elapsedMs = v.elapsedMs === null ? null : isFiniteNum(v.elapsedMs) && v.elapsedMs >= 0 ? v.elapsedMs : undefined;
  const solvedAt = v.solvedAt === null ? null : isFiniteNum(v.solvedAt) ? v.solvedAt : undefined;
  if (elapsedMs === undefined || solvedAt === undefined) return null;
  return {
    index: v.index,
    word: v.word,
    meaning: v.meaning,
    ...parseIdiomDetails(v, v.word),
    solvedBy,
    points: v.points,
    elapsedMs,
    solvedAt,
  };
};

const parseGame = (v: unknown): QuizGame | null => {
  if (!isObj(v)) return null;
  const phase = parsePhase(v.phase);
  const mode = parseMode(v.mode);
  const pack = parsePack(v.pack);
  if (!phase || !mode) return null;
  if (
    !isPosInt(v.game) ||
    !isPosInt(v.version) ||
    !isNonEmptyStr(v.hostId) ||
    !isPosInt(v.totalQuestions) ||
    !Array.isArray(v.questions) ||
    !Array.isArray(v.players) ||
    !Array.isArray(v.records) ||
    !isFiniteNum(v.startedAt) ||
    !isNonNegInt(v.questionIndex) ||
    !isFiniteNum(v.questionStartedAt) ||
    !(v.revealStartedAt === null || isFiniteNum(v.revealStartedAt)) ||
    !isFiniteNum(v.revealDurationMs) ||
    !(v.endedAt === null || isFiniteNum(v.endedAt))
  ) {
    return null;
  }
  const questions: QuizQuestion[] = [];
  for (const item of v.questions) {
    const q = parseQuestion(item);
    if (!q) return null;
    questions.push(q);
  }
  const players: QuizPlayer[] = [];
  for (const item of v.players) {
    const p = parsePlayer(item);
    if (!p) return null;
    players.push(p);
  }
  const records: QuizQuestionRecord[] = [];
  for (const item of v.records) {
    const r = parseRecord(item);
    if (!r) return null;
    records.push(r);
  }
  return {
    game: v.game,
    version: v.version,
    hostId: v.hostId,
    mode,
    pack,
    totalQuestions: v.totalQuestions,
    questions,
    players,
    startedAt: v.startedAt,
    phase,
    questionIndex: v.questionIndex,
    questionStartedAt: v.questionStartedAt,
    revealStartedAt: v.revealStartedAt,
    revealDurationMs: v.revealDurationMs,
    records,
    endedAt: v.endedAt,
  };
};

export const parseQuizEvent = (raw: unknown): QuizEvent | null => {
  if (!isObj(raw) || !isNonEmptyStr(raw.playerId)) return null;
  const { type, playerId } = raw;
  if (type === "start" || type === "state") {
    const game = parseGame(raw.game);
    if (!game) return null;
    if (raw.sentAt === undefined) return { type, playerId, game };
    return isFiniteNum(raw.sentAt) ? { type, playerId, game, sentAt: raw.sentAt } : null;
  }
  if (type === "guess") {
    if (!isPosInt(raw.game) || !isNonNegInt(raw.questionIndex) || typeof raw.text !== "string" || raw.text.length > 80) {
      return null;
    }
    return { type, playerId, game: raw.game, questionIndex: raw.questionIndex, text: raw.text };
  }
  if (type === "wrong") {
    if (
      !isPosInt(raw.game) ||
      !isNonNegInt(raw.questionIndex) ||
      !isNonEmptyStr(raw.byId) ||
      !isNonEmptyStr(raw.text) ||
      !isFiniteNum(raw.at)
    ) {
      return null;
    }
    return {
      type,
      playerId,
      game: raw.game,
      questionIndex: raw.questionIndex,
      byId: raw.byId,
      text: raw.text,
      at: raw.at,
    };
  }
  if (type === "rematch") {
    if (!isPosInt(raw.game)) return null;
    const mode = raw.mode === undefined ? undefined : parseMode(raw.mode);
    if (raw.mode !== undefined && !mode) return null;
    return mode ? { type, playerId, game: raw.game, mode } : { type, playerId, game: raw.game };
  }
  if (type === "sync") {
    return { type, playerId };
  }
  if (type === "settings") {
    if (!isQuizQuestionCount(raw.count)) return null;
    if (raw.pack === undefined) return { type, playerId, count: raw.count };
    return isQuizPack(raw.pack) ? { type, playerId, count: raw.count, pack: raw.pack } : null;
  }
  return null;
};
