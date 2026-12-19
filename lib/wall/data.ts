/** 벽 뚫기 어법 데이터 모음·팩 고르기(순수) */
import { BOSS_TRIPLES } from "./data-boss";
import { LOANWORD_PAIRS } from "./data-loanword";
import { SPELLING_PAIRS } from "./data-spelling";
import { STANDARD_PAIRS } from "./data-standard";
import type { WallCategory, WallPack, WallQuestion } from "./types";

const PREFIX: Record<WallCategory, string> = { spelling: "sp", standard: "st", loanword: "lw" };

const pad = (n: number) => String(n).padStart(3, "0");

const fromPairs = (category: WallCategory, pairs: readonly (readonly [string, string, string])[]): WallQuestion[] =>
  pairs.map(([answer, wrong, rule], i) => ({
    id: `${PREFIX[category]}-${pad(i + 1)}`,
    category,
    answer,
    options: [answer, wrong],
    rule,
    boss: false,
  }));

export const NORMAL_WALLS: readonly WallQuestion[] = [
  ...fromPairs("spelling", SPELLING_PAIRS),
  ...fromPairs("standard", STANDARD_PAIRS),
  ...fromPairs("loanword", LOANWORD_PAIRS),
];

export const BOSS_WALLS: readonly WallQuestion[] = BOSS_TRIPLES.map(([category, answer, w1, w2, rule], i) => ({
  id: `boss-${pad(i + 1)}`,
  category,
  answer,
  options: [answer, w1, w2],
  rule,
  boss: true,
}));

export const WALL_QUESTIONS: readonly WallQuestion[] = [...NORMAL_WALLS, ...BOSS_WALLS];

const byId = new Map(WALL_QUESTIONS.map((q) => [q.id, q]));

export const questionById = (id: string): WallQuestion | null => byId.get(id) ?? null;

export const normalWallsFor = (pack: WallPack): readonly WallQuestion[] =>
  pack === "all" ? NORMAL_WALLS : NORMAL_WALLS.filter((q) => q.category === pack);

export const bossWallsFor = (pack: WallPack): readonly WallQuestion[] =>
  pack === "all" ? BOSS_WALLS : BOSS_WALLS.filter((q) => q.category === pack);
