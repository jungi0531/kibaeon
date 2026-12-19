/**
 * 벽 뚫기 로컬 기록(순수 직렬화 + 안전한 저장소 접근).
 * - 최고 기록은 PC·모바일을 따로 둔다(모바일은 제한시간이 길어 같은 줄에 두면 불공정).
 * - 틀린 벽 id 목록은 "틀린 벽만 다시 도전"에 쓴다.
 * - 저장소에서 읽은 값은 unknown 으로 받아 검증하고, 실패는 조용히 넘어간다(게임 흐름을 막지 않음).
 */
import { questionById } from "./data";
import type { WallDevice } from "./engine";
import type { WallQuestion } from "./types";

export interface WallBest {
  score: number;
  maxCombo: number;
  clearedWalls: number;
}

export interface KeyValueStore {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const EMPTY_BEST: WallBest = { score: 0, maxCombo: 0, clearedWalls: 0 };
export const MISSED_STORAGE_KEY = "kibaeon:wall:missed";
export const MAX_MISSED = 30;
const MAX_NUMBER = 10_000_000;

export const bestStorageKey = (device: WallDevice): string => `kibaeon:wall:best:${device}`;

const parseJson = (raw: string | null): unknown => {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= MAX_NUMBER ? Math.floor(value) : 0;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const parseBest = (raw: string | null): WallBest => {
  const data = parseJson(raw);
  if (!isRecord(data)) return { ...EMPTY_BEST };
  return { score: count(data.score), maxCombo: count(data.maxCombo), clearedWalls: count(data.clearedWalls) };
};

export const serializeBest = (best: WallBest): string => JSON.stringify(best);

export const mergeBest = (prev: WallBest, run: WallBest): { best: WallBest; isNewBest: boolean } => ({
  best: {
    score: Math.max(prev.score, run.score),
    maxCombo: Math.max(prev.maxCombo, run.maxCombo),
    clearedWalls: Math.max(prev.clearedWalls, run.clearedWalls),
  },
  isNewBest: run.score > prev.score,
});

const safeGet = (store: KeyValueStore | null, key: string): string | null => {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const safeSet = (store: KeyValueStore | null, key: string, value: string): void => {
  try {
    store?.setItem(key, value);
  } catch {
    // 저장 실패는 조용히 무시
  }
};

export const loadBest = (store: KeyValueStore | null, device: WallDevice): WallBest => parseBest(safeGet(store, bestStorageKey(device)));

/** 이번 판 기록을 합쳐 저장하고, 합친 최고 기록과 새 기록 여부를 돌려준다 */
export const saveRun = (store: KeyValueStore | null, device: WallDevice, run: WallBest) => {
  const merged = mergeBest(loadBest(store, device), run);
  safeSet(store, bestStorageKey(device), serializeBest(merged.best));
  return merged;
};

export const parseMissedIds = (raw: string | null): string[] => {
  const data = parseJson(raw);
  if (!Array.isArray(data)) return [];
  const ids = data.filter((v): v is string => typeof v === "string" && questionById(v) !== null);
  return [...new Set(ids)].slice(0, MAX_MISSED);
};

/** 이번에 틀린 벽을 앞에 두고, 다시 도전에서 통과한 벽은 뺀다 */
export const mergeMissedIds = (prev: readonly string[], missedNow: readonly string[], passedNow: readonly string[]): string[] => {
  const passed = new Set(passedNow);
  return [...new Set([...missedNow, ...prev])].filter((id) => !passed.has(id)).slice(0, MAX_MISSED);
};

export const loadMissedIds = (store: KeyValueStore | null): string[] => parseMissedIds(safeGet(store, MISSED_STORAGE_KEY));

export const loadMissed = (store: KeyValueStore | null): WallQuestion[] =>
  loadMissedIds(store).flatMap((id) => {
    const q = questionById(id);
    return q ? [q] : [];
  });

export const saveMissed = (store: KeyValueStore | null, questions: readonly WallQuestion[]): void =>
  safeSet(store, MISSED_STORAGE_KEY, JSON.stringify(questions.map((q) => q.id).slice(0, MAX_MISSED)));
