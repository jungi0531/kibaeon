import { describe, expect, it } from "vitest";
import { SENTENCES } from "@/lib/sentences";
import {
  BEST_OF,
  ROUNDS_TO_WIN,
  SENTENCES_PER_ROUND,
  pickSentence,
  roundMarks,
  roundWins,
  seriesLabel,
  seriesWinnerId,
  type RoundRecord,
} from "./series";

const A = "aaaa-1111";
const B = "bbbb-2222";
const rec = (round: number, winnerId: string | null, byForfeit = false): RoundRecord => ({
  round,
  sentenceId: round + 1,
  winnerId,
  byForfeit,
  results: {},
});

describe("시리즈 설정", () => {
  it("판 수는 선승 수에서 나온다(best-of = 2×선승−1)", () => {
    expect(BEST_OF).toBe(2 * ROUNDS_TO_WIN - 1);
    expect(ROUNDS_TO_WIN).toBe(3);
    expect(BEST_OF).toBe(5);
    expect(seriesLabel()).toBe("5판 3선승");
    expect(seriesLabel()).toBe(`${BEST_OF}판 ${ROUNDS_TO_WIN}선승`);
  });

  it("지금은 한 판에 한 문장만 지원한다(start 이벤트가 문장 하나를 싣는다)", () => {
    expect(SENTENCES_PER_ROUND).toBe(1);
  });
});

describe("점수", () => {
  it("빈 시리즈는 0점, 승자 없음", () => {
    expect(roundWins([], A)).toBe(0);
    expect(seriesWinnerId([])).toBeNull();
    expect(roundMarks([], A)).toEqual([]);
  });

  it("무승부 판은 점수에 들어가지 않는다", () => {
    const rounds = [rec(0, A), rec(1, null), rec(2, B)];
    expect(roundWins(rounds, A)).toBe(1);
    expect(roundWins(rounds, B)).toBe(1);
    expect(seriesWinnerId(rounds)).toBeNull();
    expect(roundMarks(rounds, A)).toEqual(["win", "draw", "lose"]);
    expect(roundMarks(rounds, B)).toEqual(["lose", "draw", "win"]);
  });

  it(`먼저 ${ROUNDS_TO_WIN}판 이긴 사람이 시리즈 승자`, () => {
    const wins = Array.from({ length: ROUNDS_TO_WIN }, (_, i) => rec(i, B));
    expect(seriesWinnerId(wins.slice(0, -1))).toBeNull();
    expect(seriesWinnerId(wins)).toBe(B);
    expect(seriesWinnerId([rec(0, A), ...wins])).toBe(B);
  });

  it("부전승 판은 그 판만으로 시리즈가 끝난다", () => {
    expect(seriesWinnerId([rec(0, A, true)])).toBe(A);
    expect(seriesWinnerId([rec(0, B), rec(1, A, true)])).toBe(A);
  });
});

describe("pickSentence (시리즈 안에서 같은 문장 없이)", () => {
  it("쓴 문장은 고르지 않는다", () => {
    const used = SENTENCES.slice(0, SENTENCES.length - 2).map((s) => s.id);
    for (const r of [0, 0.4, 0.999]) {
      const picked = pickSentence(used, () => r);
      expect(used).not.toContain(picked.id);
    }
  });

  it("rng 로 결정된다(경계값 포함)", () => {
    expect(pickSentence([], () => 0).id).toBe(SENTENCES[0].id);
    expect(pickSentence([], () => 0.9999999).id).toBe(SENTENCES[SENTENCES.length - 1].id);
    expect(pickSentence([], () => 1).id).toBe(SENTENCES[SENTENCES.length - 1].id);
  });

  it("모두 썼으면 마지막에 쓴 문장만 빼고 고른다", () => {
    const all = SENTENCES.map((s) => s.id);
    const last = all[all.length - 1];
    for (const r of [0, 0.5, 0.9999]) expect(pickSentence(all, () => r).id).not.toBe(last);
  });

  it("목록에 없는 id 나 중복이 섞여 있어도 괜찮다", () => {
    expect(pickSentence([999_999, 1, 1], () => 0).id).toBe(SENTENCES[1].id);
  });
});
