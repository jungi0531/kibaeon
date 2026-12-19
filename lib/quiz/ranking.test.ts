import { describe, expect, it } from "vitest";
import type { QuizPlayer, QuizQuestionRecord } from "./engine";
import { computeQuizTitles, rankQuizPlayers } from "./ranking";

const player = (overrides: Partial<QuizPlayer> & { id: string }): QuizPlayer => ({
  nickname: overrides.id,
  character: "mieum",
  score: 0,
  noHintCount: 0,
  correctCount: 0,
  totalCorrectElapsedMs: 0,
  wrongCount: 0,
  left: false,
  ...overrides,
});

describe("순위 & 동점 타이브레이커 (총점 → 노힌트 정답 수 → 평균 속도)", () => {
  it("총점이 같으면 노힌트(+3점) 정답 수가 많은 사람이 앞선다", () => {
    const ranked = rankQuizPlayers(
      [
        player({ id: "a", score: 4, noHintCount: 1, correctCount: 3, totalCorrectElapsedMs: 12_000 }),
        player({ id: "b", score: 4, noHintCount: 2, correctCount: 2, totalCorrectElapsedMs: 8_000 }),
      ],
      "a",
    );
    expect(ranked.map((r) => r.id)).toEqual(["b", "a"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2]);
  });

  it("총점과 노힌트 수가 같으면 평균 정답 속도가 빠른 사람이 앞선다", () => {
    const ranked = rankQuizPlayers(
      [
        player({ id: "a", score: 4, noHintCount: 2, correctCount: 2, totalCorrectElapsedMs: 6_000 }),
        player({ id: "b", score: 4, noHintCount: 2, correctCount: 2, totalCorrectElapsedMs: 4_000 }),
      ],
      "a",
    );
    expect(ranked.map((r) => r.id)).toEqual(["b", "a"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2]);
  });

  it("모든 기준이 완전히 같으면 공동 순위가 된다", () => {
    const ranked = rankQuizPlayers([player({ id: "a" }), player({ id: "b" })], "a");
    expect(ranked.map((r) => r.rank)).toEqual([1, 1]);
  });
});

describe("파티 칭호 조건", () => {
  it("전원 0점·오답 2회 이하이면 칭호를 노출하지 않는다", () => {
    const titles = computeQuizTitles(
      [player({ id: "a", wrongCount: 2 }), player({ id: "b", wrongCount: 1 })],
      [],
    );
    expect(titles).toEqual([]);
  });

  it("조건을 충족하는 플레이어에게 최속 정답·노힌트 장인·열정 추리왕을 부여한다", () => {
    const players = [
      player({ id: "a", score: 4, noHintCount: 2, correctCount: 2, totalCorrectElapsedMs: 5_000, wrongCount: 1 }),
      player({ id: "b", score: 1, noHintCount: 0, correctCount: 1, totalCorrectElapsedMs: 6_000, wrongCount: 5 }),
    ];
    const records: QuizQuestionRecord[] = [
      { index: 0, word: "고진감래", meaning: "m", hanja: "", eumhun: null, solvedBy: "a", points: 2, elapsedMs: 1_800, solvedAt: 2_800 },
      { index: 1, word: "일석이조", meaning: "m", hanja: "", eumhun: null, solvedBy: "a", points: 2, elapsedMs: 3_200, solvedAt: 6_000 },
      { index: 2, word: "전화위복", meaning: "m", hanja: "", eumhun: null, solvedBy: "b", points: 1, elapsedMs: 6_000, solvedAt: 12_000 },
    ];
    const titles = computeQuizTitles(players, records);
    expect(titles).toEqual([
      { kind: "fastest", label: "최속 정답", playerId: "a", detail: "1.8초" },
      { kind: "noHint", label: "노힌트 장인", playerId: "a", detail: "2회" },
      { kind: "passionate", label: "열정 추리왕", playerId: "b", detail: "5회 시도" },
    ]);
  });
});

import { quizWinnerIds } from "./ranking";

describe("공동 우승과 칭호 라벨", () => {
  it("공동 1위(점수>0)는 모두 우승자다", () => {
    const ranked = rankQuizPlayers(
      [
        player({ id: "a", score: 4, noHintCount: 1, correctCount: 2, totalCorrectElapsedMs: 8_000 }),
        player({ id: "b", score: 4, noHintCount: 1, correctCount: 2, totalCorrectElapsedMs: 8_000 }),
        player({ id: "c", score: 1, correctCount: 1, totalCorrectElapsedMs: 9_000 }),
      ],
      "a",
    );
    expect(quizWinnerIds(ranked)).toEqual(["a", "b"]);
    expect(quizWinnerIds(rankQuizPlayers([player({ id: "a" }), player({ id: "b" })], "a"))).toEqual([]);
  });

  it("칭호 라벨에는 이모지가 없다", () => {
    const titles = computeQuizTitles(
      [player({ id: "a", noHintCount: 1, score: 2, correctCount: 1, totalCorrectElapsedMs: 1_000, wrongCount: 3 })],
      [{ index: 0, word: "고진감래", meaning: "m", hanja: "", eumhun: null, solvedBy: "a", points: 2, elapsedMs: 1_000, solvedAt: 2_000 }],
    );
    expect(titles).toHaveLength(3);
    for (const t of titles) expect(t.label).toMatch(/^[가-힣 ]+$/);
  });
});
