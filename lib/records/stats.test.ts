import { describe, expect, it } from "vitest";
import { formatRecordDate, modeLabel, parseRecordEntry, resultLabel, summarize, type RecordEntry } from "./stats";

const entry = (over: Partial<RecordEntry>): RecordEntry => ({
  id: "r1",
  createdAt: "2026-12-17T05:05:00.000Z",
  mode: "practice",
  wpm: 300,
  accuracy: 95,
  timeMs: 10_000,
  finished: true,
  outcome: null,
  byForfeit: false,
  ...over,
});

describe("summarize", () => {
  it("빈 목록", () => {
    expect(summarize([])).toEqual({
      total: 0,
      practiceCount: 0,
      duelCount: 0,
      bestWpm: null,
      averageAccuracy: null,
      wins: 0,
      losses: 0,
      draws: 0,
      forfeitWins: 0,
    });
  });

  it("최고 타수·평균 정확도는 완주한 기록만, 평균은 반올림", () => {
    const s = summarize([
      entry({ wpm: 300, accuracy: 90 }),
      entry({ wpm: 410, accuracy: 97, mode: "duel", outcome: "win" }),
      entry({ wpm: null, accuracy: null, timeMs: null, finished: false, mode: "duel", outcome: "lose" }),
      entry({ wpm: 250, accuracy: 96 }),
    ]);
    expect(s.bestWpm).toBe(410);
    expect(s.averageAccuracy).toBe(94); // (90+97+96)/3 = 94.33
    expect(s.total).toBe(4);
    expect(s.practiceCount).toBe(2);
    expect(s.duelCount).toBe(2);
  });

  it("승·패·무, 부전승은 승리에도 포함", () => {
    const s = summarize([
      entry({ mode: "duel", outcome: "win" }),
      entry({ mode: "duel", outcome: "win", byForfeit: true, finished: false, wpm: null, accuracy: null, timeMs: null }),
      entry({ mode: "duel", outcome: "lose" }),
      entry({ mode: "duel", outcome: "draw" }),
      entry({ mode: "practice" }),
    ]);
    expect(s).toMatchObject({ wins: 2, losses: 1, draws: 1, forfeitWins: 1 });
  });

  it("완주 기록이 하나도 없으면 최고 타수·평균 정확도는 null", () => {
    const s = summarize([entry({ mode: "duel", outcome: "lose", finished: false, wpm: null, accuracy: null, timeMs: null })]);
    expect(s.bestWpm).toBeNull();
    expect(s.averageAccuracy).toBeNull();
  });
});

describe("표시 문구", () => {
  it("모드", () => {
    expect(modeLabel("practice")).toBe("연습");
    expect(modeLabel("duel")).toBe("대결");
  });

  it("결과", () => {
    expect(resultLabel(entry({ mode: "practice" }))).toBe("—");
    expect(resultLabel(entry({ mode: "duel", outcome: "win" }))).toBe("승리");
    expect(resultLabel(entry({ mode: "duel", outcome: "win", byForfeit: true }))).toBe("부전승");
    expect(resultLabel(entry({ mode: "duel", outcome: "lose" }))).toBe("패배");
    expect(resultLabel(entry({ mode: "duel", outcome: "lose", finished: false }))).toBe("패배(미완주)");
    expect(resultLabel(entry({ mode: "duel", outcome: "draw" }))).toBe("무승부");
    expect(resultLabel(entry({ mode: "duel", outcome: null }))).toBe("—");
  });

  it("날짜는 한국 시간", () => {
    expect(formatRecordDate("2026-12-17T05:05:00.000Z")).toBe("12월 17일 14:05");
    expect(formatRecordDate("2026-12-31T15:30:00.000Z")).toBe("1월 1일 00:30");
    expect(formatRecordDate("not a date")).toBe("—");
  });
});

describe("parseRecordEntry (DB 행 검증)", () => {
  const row = {
    id: "0b5e",
    created_at: "2026-12-17T05:05:00+00:00",
    mode: "duel",
    wpm: 320,
    accuracy: 96,
    time_ms: 5000,
    finished: true,
    outcome: "win",
    by_forfeit: false,
  };

  it("정상 행", () => {
    expect(parseRecordEntry(row)).toEqual({
      id: "0b5e",
      createdAt: "2026-12-17T05:05:00+00:00",
      mode: "duel",
      wpm: 320,
      accuracy: 96,
      timeMs: 5000,
      finished: true,
      outcome: "win",
      byForfeit: false,
    });
  });

  it("예전 게스트 행처럼 비어 있는 값은 기본값으로", () => {
    expect(parseRecordEntry({ ...row, mode: undefined, finished: undefined, by_forfeit: undefined, outcome: undefined })).toMatchObject({
      mode: "duel",
      finished: true,
      byForfeit: false,
      outcome: null,
    });
  });

  it("이상한 값은 null", () => {
    expect(parseRecordEntry(null)).toBeNull();
    expect(parseRecordEntry({ ...row, id: 3 })).toBeNull();
    expect(parseRecordEntry({ ...row, mode: "race" })).toBeNull();
    expect(parseRecordEntry({ ...row, outcome: "great" })).toBeNull();
    expect(parseRecordEntry({ ...row, wpm: "fast" })).toBeNull();
  });
});

describe("비현실적인 기록 제외", () => {
  it("1400타/분 같은 비현실적 기록은 최고 타수·평균·목록에서 빠진다", () => {
    const s = summarize([
      entry({ wpm: 1400, accuracy: 100, timeMs: 2186 }),
      entry({ wpm: 379, accuracy: 91, timeMs: 7915 }),
    ]);
    expect(s.bestWpm).toBe(379);
    expect(s.practiceCount).toBe(1);
  });
});
