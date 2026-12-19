import { describe, expect, it } from "vitest";
import { NORMAL_WALLS } from "./data";
import {
  WALL_COPY,
  crashHeadline,
  heartsLabel,
  resultHeadline,
  retryButtonLabel,
  wallNumberLabel,
} from "./copy";

const BANNED = /1\s*:\s*1|1대1|일대일/;
const EMOJI = /\p{Extended_Pictographic}/u;

describe("벽 뚫기 문구", () => {
  it("고정 문구에 금지어·이모지가 없다", () => {
    for (const text of Object.values(WALL_COPY)) {
      expect(text).not.toMatch(BANNED);
      expect(text).not.toMatch(EMOJI);
    }
  });
  it("충돌 제목: 틀린 문 / 시간 초과 / 마지막 하트", () => {
    const q = NORMAL_WALLS[0];
    expect(crashHeadline({ question: q, typed: "몇일", doorIndex: 1, final: false, durationMs: 2000 })).toBe("쿵! 다른 문이었어요");
    expect(crashHeadline({ question: q, typed: null, doorIndex: null, final: false, durationMs: 2000 })).toBe("벽이 먼저 닿았어요");
    expect(crashHeadline({ question: q, typed: null, doorIndex: null, final: true, durationMs: 500 })).toBe("하트를 다 썼어요");
  });
  it("벽 번호·하트 라벨", () => {
    expect(wallNumberLabel(12, false)).toBe("12번째 벽");
    expect(wallNumberLabel(10, true)).toBe("10번째 벽 · 보스");
    expect(heartsLabel(2, 3)).toBe("하트 3개 중 2개 남음");
  });
  it("결과 제목", () => {
    expect(resultHeadline({ mode: "normal", cleared: 0 })).toBe("첫 벽부터 다시 가 봐요");
    expect(resultHeadline({ mode: "normal", cleared: 7 })).toBe("벽 7장을 뚫었어요");
    expect(resultHeadline({ mode: "retry", cleared: 2 })).toBe("다시 도전 끝! 2장을 뚫었어요");
  });
  it("다시 도전 버튼은 개수를 보여 준다", () => {
    expect(retryButtonLabel(3)).toBe("틀린 벽 3장만 다시 도전");
  });
});
