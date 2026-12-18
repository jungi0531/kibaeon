import { describe, expect, it } from "vitest";
import type { QuizQuestionRecord } from "./engine";
import { filterReviewRecords, formatElapsedSec, quizInviteUrl } from "./view";

describe("퀴즈 표시 헬퍼", () => {
  it("소요 시간은 소수 첫째 자리 초로 표시한다", () => {
    expect(formatElapsedSec(0)).toBe("0.0초");
    expect(formatElapsedSec(2_340)).toBe("2.3초");
    expect(formatElapsedSec(14_960)).toBe("15.0초");
  });

  it("초대 URL은 /quiz/{code} 경로를 만든다", () => {
    expect(quizInviteUrl("K7P2QX", "https://kibaeon.com")).toBe("https://kibaeon.com/quiz/K7P2QX");
    expect(quizInviteUrl("K7P2QX", "")).toBe("/quiz/K7P2QX");
  });

  it("복습 필터: missed 탭은 내가 못 맞힌 문제를 걸러내고 all 탭은 전체를 반환한다", () => {
    const records: QuizQuestionRecord[] = [
      { index: 0, word: "고진감래", meaning: "m1", solvedBy: "me", points: 2, elapsedMs: 2_000, solvedAt: 3_000 },
      { index: 1, word: "일석이조", meaning: "m2", solvedBy: "other", points: 1, elapsedMs: 6_000, solvedAt: 9_000 },
      { index: 2, word: "전화위복", meaning: "m3", solvedBy: null, points: 0, elapsedMs: null, solvedAt: null },
    ];
    expect(filterReviewRecords(records, "all", "me")).toHaveLength(3);
    expect(filterReviewRecords(records, "missed", "me").map((r) => r.word)).toEqual(["일석이조", "전화위복"]);
  });
});

import { quizWinnerHeadline } from "./view";

describe("초대 링크 문제 수·우승 문구", () => {
  it("초대 URL 에 유효한 문제 수를 싣는다", () => {
    expect(quizInviteUrl("K7P2QX", "https://kibaeon.com/", 20)).toBe("https://kibaeon.com/quiz/K7P2QX?count=20");
    expect(quizInviteUrl("K7P2QX", "", 30)).toBe("/quiz/K7P2QX?count=30");
  });

  it("우승자가 여럿이면 쉼표로 이어 쓴다", () => {
    expect(quizWinnerHeadline(["준기"])).toBe("준기 우승!");
    expect(quizWinnerHeadline(["준기", "민수"])).toBe("준기, 민수 우승!");
    expect(quizWinnerHeadline([])).toBe("모두 수고했어요!");
  });
});
