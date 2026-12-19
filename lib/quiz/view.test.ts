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
      { index: 0, word: "고진감래", meaning: "m1", hanja: "", eumhun: null, solvedBy: "me", points: 2, elapsedMs: 2_000, solvedAt: 3_000 },
      { index: 1, word: "일석이조", meaning: "m2", hanja: "", eumhun: null, solvedBy: "other", points: 1, elapsedMs: 6_000, solvedAt: 9_000 },
      { index: 2, word: "전화위복", meaning: "m3", hanja: "", eumhun: null, solvedBy: null, points: 0, elapsedMs: null, solvedAt: null },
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

import {
  QUIZ_COPY_PROMPT,
  QUIZ_COPY_RETRY_HINT,
  QUIZ_SKIP_ENTER_HINT,
  formatEumhunLine,
  formatEumhunSlot,
  quizHintStatus,
  quizPackBadge,
  quizRoomPath,
} from "./view";

describe("팩 배지·방 주소", () => {
  it("대기실 배지: 팩 이름 · 문제 수", () => {
    expect(quizPackBadge("kbs", 10)).toBe("KBS 빈출 · 10문제");
    expect(quizPackBadge("all", 10)).toBe("사자성어 전체 · 10문제");
    expect(quizPackBadge("basic", 20)).toBe("입문·기본 · 20문제");
  });

  it("방 주소: 전체 팩이면 pack 을 생략한다", () => {
    expect(quizRoomPath("K7P2QX", 10, "all")).toBe("/quiz/K7P2QX?count=10");
    expect(quizRoomPath("K7P2QX", 20, "kbs")).toBe("/quiz/K7P2QX?count=20&pack=kbs");
    expect(quizRoomPath("K7P2QX", 30, "basic")).toBe("/quiz/K7P2QX?count=30&pack=basic");
  });

  it("초대 URL 도 팩을 싣는다(전체는 생략)", () => {
    expect(quizInviteUrl("K7P2QX", "https://kibaeon.com", 10, "kbs")).toBe("https://kibaeon.com/quiz/K7P2QX?count=10&pack=kbs");
    expect(quizInviteUrl("K7P2QX", "https://kibaeon.com", 10, "all")).toBe("https://kibaeon.com/quiz/K7P2QX?count=10");
  });
});

describe("힌트 상태 줄", () => {
  it("첫 초성 전 → 초성 n/4 → 글자 n/3", () => {
    expect(quizHintStatus(0)).toBe("5초 뒤 첫 초성 공개");
    expect(quizHintStatus(4_100)).toBe("1초 뒤 첫 초성 공개");
    expect(quizHintStatus(5_000)).toBe("초성 1/4 공개");
    expect(quizHintStatus(12_500)).toBe("초성 4/4 공개");
    expect(quizHintStatus(15_000)).toBe("글자 1/3 공개");
    expect(quizHintStatus(20_000)).toBe("글자 3/3 공개");
  });
});

describe("음훈 표시", () => {
  it("훈 음 한 칸과 ' · ' 로 이은 줄", () => {
    expect(formatEumhunSlot({ hun: "한", eum: "일" })).toBe("한 일");
    expect(
      formatEumhunLine([
        { hun: "한", eum: "일" },
        { hun: "돌", eum: "석" },
        { hun: "두", eum: "이" },
        { hun: "새", eum: "조" },
      ]),
    ).toBe("한 일 · 돌 석 · 두 이 · 새 조");
    expect(formatEumhunLine(null)).toBe("");
  });
});

describe("1인 넘기기 안내 문구", () => {
  it("따라 치기 안내·다시 치기 힌트·Enter 힌트", () => {
    expect(QUIZ_COPY_PROMPT).toBe("정답을 한 번 따라 쳐 보세요");
    expect(QUIZ_COPY_RETRY_HINT).toBe("정답을 그대로 쳐 보세요");
    expect(QUIZ_SKIP_ENTER_HINT).toBe("Enter로 바로 넘기기");
    expect([QUIZ_COPY_PROMPT, QUIZ_COPY_RETRY_HINT, QUIZ_SKIP_ENTER_HINT].join(" ")).not.toMatch(/1:1|1대1|일대일/);
  });
});

import { QUIZ_HOME_INTRO, QUIZ_META_DESCRIPTION, QUIZ_RULES } from "./view";

describe("3/2/1점·2단계 힌트 안내 문구", () => {
  it("홈 안내·메타·대기실 규칙이 3점/2점/1점을 말하고 옛 2점/1점 문구가 없다", () => {
    const all = [QUIZ_HOME_INTRO, QUIZ_META_DESCRIPTION, ...QUIZ_RULES].join(" ");
    expect(QUIZ_HOME_INTRO).toMatch(/3점.*2점.*1점/);
    expect(QUIZ_RULES.join(" ")).toContain("21초");
    expect(QUIZ_RULES.join(" ")).toContain("글자");
    expect(all).not.toContain("초성 전 정답 +2점");
    expect(all).not.toContain("힌트 전에 맞히면 2점");
    expect(all).not.toMatch(/1:1|1대1|일대일/);
  });
});
