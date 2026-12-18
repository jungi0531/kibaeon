/**
 * 튜브 대전 규칙 (순수). 방장 클라이언트가 이 함수들로 상태를 바꾸고 state 로 알린다.
 *
 * - 시작 튜브 4칸. 8칸에 먼저 닿으면 구조 승리, 0칸이면 탈락(풍덩), 혼자 남으면 최후 생존 승리.
 * - 생존자마다 공격 단어 1개(남이 치면 그 사람 -1)와 회복 단어 1개(본인만, +1). 떠 있는 단어는 모두 서로 다르다.
 * - 자연 침몰: 시작 후 12초마다, 60초 뒤로는 8초마다 생존자 전원 -1.
 * - 2분 제한: 그때까지 안 끝나면 튜브가 가장 많은 생존자가 이긴다(서로 회복만 해서 끝없이 이어지지 않게).
 */
import type { CharacterId } from "@/lib/characters";
import { TUBE_WORDS } from "./words";

export const START_TUBES = 4;
export const WIN_TUBES = 8;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
/** start 신호 뒤 카운트다운 */
export const COUNTDOWN_MS = 3000;
export const SINK_EARLY_MS = 12_000;
export const SINK_FAST_FROM_MS = 60_000;
export const SINK_FAST_MS = 8_000;
export const GAME_LIMIT_MS = 120_000;

export type Rng = () => number;
export type EndReason = "rescue" | "survival" | "timeout" | "wipeout";

export interface RosterEntry {
  playerId: string;
  nickname: string;
  character: CharacterId;
}

export interface TubePlayer extends RosterEntry {
  /** 입장 순서(0부터). 동점 순위·이름 구분에 쓴다 */
  order: number;
  tubes: number;
  /** 이 사람을 공격하는 단어(탈락하면 null) */
  attackWord: string | null;
  /** 이 사람만 칠 수 있는 회복 단어(탈락하면 null) */
  healWord: string | null;
  /** 탈락 시각(방장 시계). 살아 있으면 null */
  eliminatedAt: number | null;
  /** 경기 중 나가서(접속 끊김) 탈락했는지. 순위에서 다른 탈락자보다 아래 */
  left: boolean;
  /** 공격 성공 수 */
  attacks: number;
  /** 회복 성공 수 */
  heals: number;
}

export interface TubeGame {
  /** 판 번호(같은 방에서 다시 할 때마다 +1) */
  game: number;
  hostId: string;
  /** 경기 시작 시각(방장 시계). 침몰은 이 시각부터 센다 */
  startAt: number;
  /** 상태가 바뀔 때마다 +1. 받는 쪽은 더 오래된 버전을 버린다 */
  version: number;
  /** 지금까지 적용한 자연 침몰 횟수 */
  sinks: number;
  players: TubePlayer[];
  winnerId: string | null;
  endedAt: number | null;
  endReason: EndReason | null;
  /** 마지막으로 공격해서 탈락시킨 일 */
  lastBlow: { by: string; target: string } | null;
}

// ---------------------------------------------------------------------------
// 시간

/** k 번째(1부터) 자연 침몰 시각(시작 기준 ms) */
export const sinkTimeMs = (k: number): number => {
  const early = SINK_FAST_FROM_MS / SINK_EARLY_MS;
  return k <= early ? k * SINK_EARLY_MS : SINK_FAST_FROM_MS + (k - early) * SINK_FAST_MS;
};

/** 시작 뒤 elapsedMs 까지 있어야 할 침몰 횟수 */
export const sinksDue = (elapsedMs: number): number => {
  if (elapsedMs < SINK_EARLY_MS) return 0;
  if (elapsedMs < SINK_FAST_FROM_MS) return Math.floor(elapsedMs / SINK_EARLY_MS);
  return SINK_FAST_FROM_MS / SINK_EARLY_MS + Math.floor((elapsedMs - SINK_FAST_FROM_MS) / SINK_FAST_MS);
};

export type NextSink = { kind: "sink" | "limit"; ms: number };

/** 다음 침몰까지 남은 시간. 다음 침몰이 시간 제한 뒤면 제한까지 남은 시간 */
export const nextSinkInfo = (elapsedMs: number): NextSink => {
  const next = sinkTimeMs(sinksDue(elapsedMs) + 1);
  if (next >= GAME_LIMIT_MS) return { kind: "limit", ms: Math.max(0, GAME_LIMIT_MS - elapsedMs) };
  return { kind: "sink", ms: next - elapsedMs };
};

// ---------------------------------------------------------------------------
// 단어

export const playerOf = (g: TubeGame, playerId: string): TubePlayer | undefined => g.players.find((p) => p.playerId === playerId);

export const isAlive = (p: TubePlayer): boolean => p.eliminatedAt === null;

export const aliveCount = (g: TubeGame): number => g.players.filter(isAlive).length;

/** 지금 떠 있는 모든 단어 */
export const boardWords = (g: TubeGame): Set<string> => {
  const words = new Set<string>();
  for (const p of g.players) {
    if (p.attackWord) words.add(p.attackWord);
    if (p.healWord) words.add(p.healWord);
  }
  return words;
};

/** 쓰는 중이 아닌 단어 하나. 난수 칸이 쓰는 중이면 다음 칸으로 넘어간다 */
export const pickWord = (used: ReadonlySet<string>, rng: Rng, pool: readonly string[] = TUBE_WORDS): string => {
  const start = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  for (let i = 0; i < pool.length; i++) {
    const word = pool[(start + i) % pool.length];
    if (!used.has(word)) return word;
  }
  throw new Error("단어가 모자라요");
};

// ---------------------------------------------------------------------------
// 판 만들기

export const createTubeGame = ({
  game,
  hostId,
  startAt,
  roster,
  rng,
}: {
  game: number;
  hostId: string;
  startAt: number;
  roster: readonly RosterEntry[];
  rng: Rng;
}): TubeGame => {
  const used = new Set<string>();
  const take = () => {
    const word = pickWord(used, rng);
    used.add(word);
    return word;
  };
  const players = roster.slice(0, MAX_PLAYERS).map(
    (r, order): TubePlayer => ({
      playerId: r.playerId,
      nickname: r.nickname,
      character: r.character,
      order,
      tubes: START_TUBES,
      attackWord: take(),
      healWord: take(),
      eliminatedAt: null,
      left: false,
      attacks: 0,
      heals: 0,
    }),
  );
  return { game, hostId, startAt, version: 0, sinks: 0, players, winnerId: null, endedAt: null, endReason: null, lastBlow: null };
};

// ---------------------------------------------------------------------------
// 끝내기

/** 생존자 사이 순서: 튜브 많은 순 → 공격 많은 순 → 입장 순 */
const byStanding = (a: TubePlayer, b: TubePlayer): number => b.tubes - a.tubes || b.attacks - a.attacks || a.order - b.order;

/** 탈락자 사이 순서: 이탈 탈락은 맨 아래 → 늦게 탈락한 순 → 공격 많은 순 → 입장 순 */
const byElimination = (a: TubePlayer, b: TubePlayer): number =>
  Number(a.left) - Number(b.left) ||
  (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0) || b.attacks - a.attacks || a.order - b.order;

const end = (g: TubeGame, at: number, reason: EndReason, winnerId: string | null): TubeGame => ({
  ...g,
  endedAt: at,
  endReason: reason,
  winnerId,
});

/** 생존자가 1명 이하면 끝낸다 */
const checkSurvival = (g: TubeGame, at: number): TubeGame => {
  const alive = g.players.filter(isAlive);
  if (alive.length > 1) return g;
  return alive.length === 1 ? end(g, at, "survival", alive[0].playerId) : end(g, at, "wipeout", null);
};

// ---------------------------------------------------------------------------
// 자연 침몰 · 시간 제한

const sinkOnce = (g: TubeGame, at: number): TubeGame => {
  const players = g.players.map((p) => {
    if (!isAlive(p)) return p;
    const tubes = p.tubes - 1;
    return tubes > 0 ? { ...p, tubes } : { ...p, tubes: 0, eliminatedAt: at, attackWord: null, healWord: null };
  });
  return checkSurvival({ ...g, players, sinks: g.sinks + 1 }, at);
};

/** now 까지 밀린 침몰과 시간 제한을 적용한다. 바뀐 게 없으면 같은 객체 */
export const advanceGame = (g: TubeGame, now: number): TubeGame => {
  if (g.endedAt !== null) return g;
  let next = g;
  const elapsed = Math.min(now, g.startAt + GAME_LIMIT_MS) - g.startAt;
  const due = sinksDue(elapsed);
  while (next.endedAt === null && next.sinks < due) next = sinkOnce(next, g.startAt + sinkTimeMs(next.sinks + 1));
  if (next.endedAt === null && now >= g.startAt + GAME_LIMIT_MS) {
    const best = next.players.filter(isAlive).sort(byStanding)[0];
    next = end(next, g.startAt + GAME_LIMIT_MS, "timeout", best?.playerId ?? null);
  }
  return next === g ? g : { ...next, version: g.version + 1 };
};

// ---------------------------------------------------------------------------
// 이탈

/**
 * 방장: 경기 중 나간 참가자들을 탈락시킨다(단어 제거, 이탈 표시). 밀린 침몰을 먼저 적용하고 생존자 수를 확인한다.
 * 방장 본인·이미 탈락한 사람·모르는 사람은 무시. 바뀐 게 없으면 같은 객체
 */
export const dropLeavers = (g: TubeGame, leaverIds: readonly string[], at: number): TubeGame => {
  if (g.endedAt !== null) return g;
  const current = advanceGame(g, at);
  if (current.endedAt !== null) return current;
  const drop = (p: TubePlayer): boolean => isAlive(p) && p.playerId !== g.hostId && leaverIds.includes(p.playerId);
  if (!current.players.some(drop)) return current;
  const players = current.players.map((p) =>
    drop(p) ? { ...p, tubes: 0, eliminatedAt: at, left: true, attackWord: null, healWord: null } : p,
  );
  const next = checkSurvival({ ...current, players }, at);
  return { ...next, version: current.version + 1 };
};

// ---------------------------------------------------------------------------
// 청구

export type ClaimOutcome =
  | { kind: "attack"; by: string; target: string; eliminated: boolean }
  | { kind: "heal"; by: string };

export type ClaimResult =
  | { ok: true; game: TubeGame; outcome: ClaimOutcome }
  /** late: 먼저 먹혔거나 칠 수 없는 단어(그 사람에게만 알린다). invalid: 받을 수 없는 청구(조용히 버린다) */
  | { ok: false; reason: "late" | "invalid" };

const replacePlayer = (g: TubeGame, playerId: string, f: (p: TubePlayer) => TubePlayer): TubeGame => ({
  ...g,
  players: g.players.map((p) => (p.playerId === playerId ? f(p) : p)),
});

const attack = (g: TubeGame, by: string, target: TubePlayer, at: number, rng: Rng): ClaimResult => {
  const tubes = target.tubes - 1;
  const eliminated = tubes <= 0;
  let next = replacePlayer(g, by, (p) => ({ ...p, attacks: p.attacks + 1 }));
  if (eliminated) {
    next = replacePlayer(next, target.playerId, (p) => ({ ...p, tubes: 0, eliminatedAt: at, attackWord: null, healWord: null }));
    next = checkSurvival({ ...next, lastBlow: { by, target: target.playerId } }, at);
  } else {
    const word = pickWord(boardWords(next), rng);
    next = replacePlayer(next, target.playerId, (p) => ({ ...p, tubes, attackWord: word }));
  }
  return { ok: true, game: next, outcome: { kind: "attack", by, target: target.playerId, eliminated } };
};

const heal = (g: TubeGame, me: TubePlayer, at: number, rng: Rng): ClaimResult => {
  const tubes = Math.min(WIN_TUBES, me.tubes + 1);
  const word = pickWord(boardWords(g), rng);
  let next = replacePlayer(g, me.playerId, (p) => ({ ...p, tubes, heals: p.heals + 1, healWord: word }));
  if (tubes >= WIN_TUBES) next = end(next, at, "rescue", me.playerId);
  return { ok: true, game: next, outcome: { kind: "heal", by: me.playerId } };
};

/**
 * 방장이 도착 순서대로 부른다. 밀린 침몰을 먼저 적용한 뒤 판정한다.
 * 성공하면 버전이 오른 새 상태.
 */
export const applyClaim = (g: TubeGame, claim: { playerId: string; word: string }, now: number, rng: Rng): ClaimResult => {
  if (now < g.startAt || !TUBE_WORDS.includes(claim.word)) return { ok: false, reason: "invalid" };
  const me = playerOf(g, claim.playerId);
  if (!me) return { ok: false, reason: "invalid" };
  const current = advanceGame(g, now);
  const meNow = playerOf(current, claim.playerId);
  if (current.endedAt !== null) return { ok: false, reason: "late" };
  if (!meNow || !isAlive(meNow)) return { ok: false, reason: "invalid" };

  const target = current.players.find((p) => p.attackWord === claim.word && isAlive(p) && p.playerId !== meNow.playerId);
  const result =
    meNow.healWord === claim.word
      ? heal(current, meNow, now, rng)
      : target
        ? attack(current, meNow.playerId, target, now, rng)
        : null;
  if (!result || !result.ok) return { ok: false, reason: "late" };
  return { ...result, game: { ...result.game, version: current.version + 1 } };
};

// ---------------------------------------------------------------------------
// 순위

/** 승자 1위 → 아직 떠 있는 사람(튜브 많은 순) → 탈락자(늦게 탈락한 순). 동점은 공격 수, 입장 순 */
export const rankPlayers = (g: TubeGame): TubePlayer[] => {
  const winner = g.winnerId ? playerOf(g, g.winnerId) : undefined;
  const rest = g.players.filter((p) => p !== winner);
  const alive = rest.filter(isAlive).sort(byStanding);
  const out = rest.filter((p) => !isAlive(p)).sort(byElimination);
  return [...(winner ? [winner] : []), ...alive, ...out];
};
