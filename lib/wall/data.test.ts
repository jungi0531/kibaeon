import { describe, expect, it } from "vitest";
import { toJamo } from "@/lib/hangul";
import { BOSS_WALLS, NORMAL_WALLS, WALL_QUESTIONS, bossWallsFor, normalWallsFor, questionById } from "./data";
import { WALL_CATEGORIES, type WallQuestion } from "./types";

const isPrefix = <T>(short: readonly T[], long: readonly T[]) =>
  short.length <= long.length && short.every((x, i) => long[i] === x);

/** a 가 b 의 글자 접두어이거나 자모 접두어(받침 포함 초·중·종성 분해) */
const collides = (a: string, b: string) => b.startsWith(a) || isPrefix(toJamo(a), toJamo(b));

const BANNED = /1\s*:\s*1|1대1|일대일/;
const EMOJI = /\p{Extended_Pictographic}/u;
const HANGUL_ONLY = /^[가-힣]+$/;

describe("어법 데이터 개수", () => {
  it("일반 벽 150개 이상, 분류별 50개 이상", () => {
    expect(NORMAL_WALLS.length).toBeGreaterThanOrEqual(150);
    for (const c of WALL_CATEGORIES) expect(NORMAL_WALLS.filter((q) => q.category === c).length).toBeGreaterThanOrEqual(50);
  });
  it("보스 벽 15개 이상, 분류마다 3개 이상", () => {
    expect(BOSS_WALLS.length).toBeGreaterThanOrEqual(15);
    for (const c of WALL_CATEGORIES) expect(BOSS_WALLS.filter((q) => q.category === c).length).toBeGreaterThanOrEqual(3);
  });
});

describe.each(WALL_QUESTIONS.map((q) => [q.id, q] as const))("%s", (_id, q: WallQuestion) => {
  it("정답이 정확히 하나, 선택지 개수(일반 2·보스 3), 중복 없음", () => {
    expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
    expect(q.options).toHaveLength(q.boss ? 3 : 2);
    expect(new Set(q.options).size).toBe(q.options.length);
  });
  it("한 벽 안에서 글자·자모 접두어 충돌이 없다", () => {
    for (const a of q.options) {
      for (const b of q.options) {
        if (a !== b) expect(collides(a, b), `${a} ↔ ${b}`).toBe(false);
      }
    }
  });
  it("선택지는 한글 음절만(공백·이모지·기호 없음), 보스는 3글자 이하", () => {
    for (const o of q.options) {
      expect(o).toMatch(HANGUL_ONLY);
      if (q.boss) expect(Array.from(o).length).toBeLessThanOrEqual(3);
    }
  });
  it("규칙은 비어 있지 않고 60자 이하, 이모지·금지어 없음", () => {
    expect(q.rule.trim().length).toBeGreaterThan(0);
    expect(Array.from(q.rule).length).toBeLessThanOrEqual(60);
    expect(q.rule).not.toMatch(EMOJI);
    expect(q.rule).not.toMatch(BANNED);
  });
  it("MVP 는 문맥 없이 표기 쌍만", () => {
    expect(q.context).toBeUndefined();
  });
});

describe("고유성", () => {
  it("id 가 모두 다르다", () => {
    expect(new Set(WALL_QUESTIONS.map((q) => q.id)).size).toBe(WALL_QUESTIONS.length);
  });
  it("같은 선택지 묶음이 두 번 나오지 않는다(일반·보스 각각), 정답 표기도 겹치지 않는다", () => {
    for (const pool of [NORMAL_WALLS, BOSS_WALLS]) {
      const keys = pool.map((q) => [...q.options].sort().join("|"));
      expect(new Set(keys).size).toBe(keys.length);
      const answers = pool.map((q) => q.answer);
      expect(new Set(answers).size).toBe(answers.length);
    }
  });
  it("어떤 표기가 한 문제에서 정답이면 다른 문제에서 오답이 아니다", () => {
    const answers = new Set(WALL_QUESTIONS.map((q) => q.answer));
    for (const q of WALL_QUESTIONS) for (const o of q.options) if (o !== q.answer) expect(answers.has(o), o).toBe(false);
  });
  it("문맥이 필요한 쌍은 넣지 않는다", () => {
    const all = WALL_QUESTIONS.flatMap((q) => q.options);
    for (const w of ["어떻게", "어떡해", "낫다", "낳다"]) expect(all).not.toContain(w);
  });
});

describe("팩 고르기", () => {
  it("all 은 일반 벽 전체", () => {
    expect(normalWallsFor("all")).toHaveLength(NORMAL_WALLS.length);
  });
  it("분류 팩은 그 분류만", () => {
    for (const c of WALL_CATEGORIES) {
      const list = normalWallsFor(c);
      expect(list.length).toBeGreaterThanOrEqual(50);
      expect(list.every((q) => q.category === c && !q.boss)).toBe(true);
      expect(bossWallsFor(c).every((q) => q.category === c && q.boss)).toBe(true);
    }
  });
  it("id 로 문제를 찾고, 모르는 id 는 null", () => {
    expect(questionById(NORMAL_WALLS[0].id)).toBe(NORMAL_WALLS[0]);
    expect(questionById("nope")).toBeNull();
  });
});
