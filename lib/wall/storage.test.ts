import { describe, expect, it } from "vitest";
import { NORMAL_WALLS } from "./data";
import {
  EMPTY_BEST,
  MISSED_STORAGE_KEY,
  bestStorageKey,
  loadBest,
  loadMissed,
  mergeBest,
  mergeMissedIds,
  parseBest,
  parseMissedIds,
  saveMissed,
  saveRun,
  serializeBest,
  type KeyValueStore,
} from "./storage";

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe("최고 기록 직렬화", () => {
  it("PC·모바일 키를 따로 쓴다", () => {
    expect(bestStorageKey("pc")).not.toBe(bestStorageKey("mobile"));
  });
  it("왕복", () => {
    const best = { score: 1200, maxCombo: 9, clearedWalls: 14 };
    expect(parseBest(serializeBest(best))).toEqual(best);
  });
  it("없거나 깨졌거나 이상한 값이면 빈 기록", () => {
    expect(parseBest(null)).toEqual(EMPTY_BEST);
    expect(parseBest("{oops")).toEqual(EMPTY_BEST);
    expect(parseBest("[]")).toEqual(EMPTY_BEST);
    expect(parseBest('"x"')).toEqual(EMPTY_BEST);
    expect(parseBest(JSON.stringify({ score: -3, maxCombo: "9", clearedWalls: 2.7 }))).toEqual({ score: 0, maxCombo: 0, clearedWalls: 2 });
    expect(parseBest(JSON.stringify({ score: Number.MAX_VALUE }))).toEqual({ score: 0, maxCombo: 0, clearedWalls: 0 });
  });
});

describe("최고 기록 합치기", () => {
  it("항목마다 더 큰 값, 점수가 오르면 새 기록", () => {
    const r = mergeBest({ score: 500, maxCombo: 12, clearedWalls: 8 }, { score: 700, maxCombo: 5, clearedWalls: 9 });
    expect(r).toEqual({ best: { score: 700, maxCombo: 12, clearedWalls: 9 }, isNewBest: true });
  });
  it("점수가 같거나 낮으면 새 기록 아님", () => {
    expect(mergeBest({ score: 500, maxCombo: 1, clearedWalls: 1 }, { score: 500, maxCombo: 3, clearedWalls: 1 }).isNewBest).toBe(false);
  });
  it("0점 판은 새 기록이 아니다", () => {
    expect(mergeBest(EMPTY_BEST, EMPTY_BEST).isNewBest).toBe(false);
  });
});

describe("저장소 읽고 쓰기", () => {
  it("기기별로 저장하고 다시 읽는다", () => {
    const store = memory();
    saveRun(store, "mobile", { score: 300, maxCombo: 3, clearedWalls: 4 });
    expect(loadBest(store, "mobile")).toEqual({ score: 300, maxCombo: 3, clearedWalls: 4 });
    expect(loadBest(store, "pc")).toEqual(EMPTY_BEST);
  });
  it("저장소가 없거나 던져도 조용히 넘어간다", () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(loadBest(broken, "pc")).toEqual(EMPTY_BEST);
    expect(saveRun(broken, "pc", { score: 10, maxCombo: 1, clearedWalls: 1 }).isNewBest).toBe(true);
    expect(loadBest(null, "pc")).toEqual(EMPTY_BEST);
    expect(loadMissed(broken)).toEqual([]);
    expect(() => saveMissed(broken, [])).not.toThrow();
  });
});

describe("틀린 벽 목록", () => {
  const [a, b, c] = NORMAL_WALLS;
  it("아는 id 만, 중복 없이 읽는다", () => {
    expect(parseMissedIds(JSON.stringify([a.id, "nope", a.id, 3, b.id]))).toEqual([a.id, b.id]);
    expect(parseMissedIds(null)).toEqual([]);
    expect(parseMissedIds("{bad")).toEqual([]);
    expect(parseMissedIds('{"a":1}')).toEqual([]);
  });
  it("이번 판 틀린 벽을 앞에, 다시 도전에서 통과한 벽은 뺀다, 최대 30개", () => {
    expect(mergeMissedIds([a.id, b.id], [c.id, a.id], [b.id])).toEqual([c.id, a.id]);
    const many = NORMAL_WALLS.slice(0, 40).map((q) => q.id);
    expect(mergeMissedIds([], many, [])).toHaveLength(30);
  });
  it("문제로 되돌려 읽는다", () => {
    const store = memory();
    saveMissed(store, [a, b]);
    expect(store.data.has(MISSED_STORAGE_KEY)).toBe(true);
    expect(loadMissed(store)).toEqual([a, b]);
  });
});
