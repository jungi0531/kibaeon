/**
 * 배터리 쟁탈전 규칙 (순수). 방장 클라이언트가 이 함수들로 상태를 바꾸고 state 로 알린다.
 *
 * - 시작 5칸. 15칸(완충)에 먼저 닿으면 즉시 승리, 0칸이면 방전 탈락(관전), 혼자 남으면 최후 1인 승리.
 * - 공용 바닥 배터리 2개(slotId 0·1): 모두가 같은 단어를 보고 먼저 친 사람이 줍는다. 일반 +1칸, 급속 +2칸.
 *   주운 슬롯은 RESPAWN_MS 동안 비워 두었다가 새 단어·새 spawnId 로 다시 떨어진다(tickRespawns).
 * - 생존자마다 방전 공격 단어 1개: 다른 생존자가 치면 그 사람 -1칸, 단어 교체.
 * - 화면에 보이는 단어(공격 단어 + 바닥 단어)와 직전에 사라진 단어는 서로 겹치지 않는다.
 *   그 조건을 지킨 뒤에는 화면 단어(최대 5개)의 첫 초성이 서로 다르게 고른다(첫 타부터 목표가 하나로 정해지게).
 *   그런 후보가 없으면 첫 조건만 지킨다.
 * - 성공한 행동(줍기·공격·자연 방전)은 recentActions 에 단조 증가 seq 와 함께 최근 RECENT_ACTIONS_MAX 개를 남긴다
 *   (한 상태에 여러 행동이 겹쳐 와도 모든 클라이언트가 빠짐없이 같은 연출을 재생하게).
 * - 자연 방전: 직전 방전 때의 단계 간격(45초 전 12초, 80초 전 9초, 그 뒤 6초)으로 생존자 전원 -1칸.
 * - 120초 제한: 그때까지 안 끝나면 배터리가 가장 많은 생존자가 이긴다.
 */
import type { CharacterId } from "@/lib/characters";
import { toJamo } from "@/lib/hangul";
import type { BatteryMapId } from "./maps";
import { BATTERY_WORDS, DEFAULT_BATTERY_WORD_PACKS, getBatteryWordPool, isBatteryWord, normalizeBatteryWordPacks, type BatteryWordPackId } from "./words";

export const START_BATTERY = 5;
export const FULL_BATTERY = 15;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
/** start 신호 뒤 카운트다운 */
export const COUNTDOWN_MS = 3000;
export const GAME_LIMIT_MS = 120_000;
/** 주운 바닥 슬롯이 비어 있는 시간 */
export const RESPAWN_MS = 500;
export const DRAIN_EARLY_MS = 12_000;
export const DRAIN_MID_FROM_MS = 45_000;
export const DRAIN_MID_MS = 9_000;
export const DRAIN_LATE_FROM_MS = 80_000;
export const DRAIN_LATE_MS = 6_000;
/** 바닥 배터리 칸 수 */
export const BATTERY_DELTA = { normal: 1, fast: 2 } as const;
/** 직전에 사라진 단어를 이만큼 기억해 곧바로 다시 나오지 않게 한다 */
export const RECENT_WORDS_MAX = 6;
/** stolen 판정용으로 기억하는 최근 줍기 */
export const RECENT_PICKUPS_MAX = 6;
/** 모두가 같은 연출을 재생하도록 상태에 남기는 최근 행동 수 */
export const RECENT_ACTIONS_MAX = 6;

export type Rng = () => number;
export type EndReason = "full" | "survival" | "timeout" | "wipeout";
export type BatteryKind = "normal" | "fast";
export type SlotId = 0 | 1;

export interface RosterEntry {
  playerId: string;
  nickname: string;
  character: CharacterId;
}

export interface BatteryPlayer extends RosterEntry {
  /** 입장 순서(0부터). 동점 순위·이름 구분에 쓴다 */
  order: number;
  battery: number;
  /** 이 사람을 방전시키는 단어(탈락하면 null) */
  attackWord: string | null;
  /** 탈락 시각(방장 시계). 살아 있으면 null */
  eliminatedAt: number | null;
  /** 경기 중 나가서(접속 끊김) 탈락했는지. 순위 맨 아래 */
  left: boolean;
  /** 공격 성공 수 */
  attacks: number;
  /** 바닥 배터리 줍기 수 */
  pickups: number;
}

export interface FloorSlot {
  slotId: SlotId;
  /** 스폰마다 오르는 고유 번호. 빈 슬롯은 마지막(주워진) 번호를 그대로 둔다 */
  spawnId: number;
  /** 빈 슬롯이면 null */
  word: string | null;
  kind: BatteryKind | null;
  /** 빈 슬롯이 다시 채워질 시각(방장 시계). 차 있으면 null */
  respawnAt: number | null;
}

export interface RecentPickup {
  slotId: SlotId;
  spawnId: number;
  byId: string;
  at: number;
}

/** 성공한 행동 하나(모든 클라이언트가 같은 연출을 재생하게). seq 는 판 안에서 1부터 단조 증가 */
export interface ActionRecord {
  seq: number;
  kind: "pickup" | "attack" | "drain";
  actorId: string | null;
  targetId: string | null;
  slotId: SlotId | null;
  delta: number;
  batteryKind: BatteryKind | null;
  word: string | null;
  at: number;
}

export interface BatteryGame {
  /** 판 번호(같은 방에서 다시 할 때마다 +1) */
  game: number;
  /** 이 판의 아레나 배경 맵(방장이 시작 때 고른다) */
  mapId: BatteryMapId;
  /** 이 판에서 쓰는 단어 모음(방장이 시작 때 정해 방 전체 동기화) */
  wordPacks: BatteryWordPackId[];
  hostId: string;
  /** 경기 시작 시각(방장 시계). 방전은 이 시각부터 센다 */
  startAt: number;
  /** 상태가 바뀔 때마다 +1. 받는 쪽은 더 오래된 버전을 버린다 */
  version: number;
  /** 지금까지 적용한 자연 방전 횟수 */
  drains: number;
  players: BatteryPlayer[];
  slots: [FloorSlot, FloorSlot];
  /** 지금까지 스폰한 바닥 배터리 수(= 마지막 spawnId) */
  spawnCount: number;
  /** 마지막 급속 배터리 뒤로 스폰한 수 */
  sinceFast: number;
  /** 직전에 사라진 단어(오래된 것부터) */
  recentWords: string[];
  recentPickups: RecentPickup[];
  /** 최근 행동(오래된 것부터, 최대 RECENT_ACTIONS_MAX 개) */
  recentActions: ActionRecord[];
  winnerId: string | null;
  endedAt: number | null;
  endReason: EndReason | null;
}

// ---------------------------------------------------------------------------
// 시간

/** 이 시각(시작 기준)에 방전이 일어났을 때 다음 방전까지의 간격 */
export const drainIntervalAt = (elapsedMs: number): number =>
  elapsedMs < DRAIN_MID_FROM_MS ? DRAIN_EARLY_MS : elapsedMs < DRAIN_LATE_FROM_MS ? DRAIN_MID_MS : DRAIN_LATE_MS;

const buildDrainTimes = (): number[] => {
  const times: number[] = [];
  let t = 0;
  for (;;) {
    t += drainIntervalAt(t);
    if (t >= GAME_LIMIT_MS) return times;
    times.push(t);
  }
};

/** 자연 방전 시각표(시작 기준 ms) */
export const DRAIN_TIMES_MS: readonly number[] = buildDrainTimes();

/** 시작 뒤 elapsedMs 까지 있어야 할 방전 횟수 */
export const drainsDue = (elapsedMs: number): number => DRAIN_TIMES_MS.filter((t) => t <= elapsedMs).length;

export type NextDrain = { kind: "drain" | "limit"; ms: number };

/** 다음 방전까지 남은 시간. 남은 방전이 없으면 시간 제한까지 */
export const nextDrainInfo = (elapsedMs: number): NextDrain => {
  const next = DRAIN_TIMES_MS.find((t) => t > elapsedMs);
  if (next === undefined) return { kind: "limit", ms: Math.max(0, GAME_LIMIT_MS - elapsedMs) };
  return { kind: "drain", ms: next - elapsedMs };
};

// ---------------------------------------------------------------------------
// 고르기

export const playerOf = (g: BatteryGame, playerId: string): BatteryPlayer | undefined => g.players.find((p) => p.playerId === playerId);

export const isAlive = (p: BatteryPlayer): boolean => p.eliminatedAt === null;

export const aliveCount = (g: BatteryGame): number => g.players.filter(isAlive).length;

/** 공격 + 줍기 */
export const activity = (p: BatteryPlayer): number => p.attacks + p.pickups;

/** 지금 화면에 보이는 모든 단어(공격 단어 + 바닥 단어) */
export const screenWords = (g: Pick<BatteryGame, "players" | "slots">): Set<string> => {
  const words = new Set<string>();
  for (const p of g.players) if (p.attackWord) words.add(p.attackWord);
  for (const s of g.slots) if (s.word) words.add(s.word);
  return words;
};

/** 쓰면 안 되는 단어: 화면 단어 + 직전에 사라진 단어 */
const blockedWords = (g: Pick<BatteryGame, "players" | "slots" | "recentWords">): Set<string> => {
  const used = screenWords(g);
  for (const w of g.recentWords) used.add(w);
  return used;
};

/** 쓰는 중이 아닌 단어 하나. 난수 칸이 쓰는 중이면 다음 칸으로 넘어간다 */
export const pickWord = (used: ReadonlySet<string>, rng: Rng, pool: readonly string[] = BATTERY_WORDS): string => {
  const start = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  for (let i = 0; i < pool.length; i++) {
    const word = pool[(start + i) % pool.length];
    if (!used.has(word)) return word;
  }
  throw new Error("단어가 모자라요");
};

/** 단어의 첫 자모(첫 초성). 된소리는 따로 센다(ㄲ ≠ ㄱ) */
export const initialOf = (word: string): string => toJamo(word)[0] ?? "";

/**
 * 새 단어: 막힌 단어(화면 + 직전 단어)는 반드시 피하고, 그중 피할 초성으로 시작하지 않는 단어를 먼저 고른다.
 * 그런 단어가 없으면 막힌 단어만 피한다(pickWord)
 */
export const pickFreshWord = (
  blocked: ReadonlySet<string>,
  avoidInitials: ReadonlySet<string>,
  rng: Rng,
  pool: readonly string[] = BATTERY_WORDS,
): string => {
  const preferred = pool.filter((w) => !blocked.has(w) && !avoidInitials.has(initialOf(w)));
  return preferred.length > 0 ? pickWord(blocked, rng, preferred) : pickWord(blocked, rng, pool);
};

/** 화면 단어들의 첫 초성(except 단어는 곧 바뀌므로 뺀다) */
const screenInitials = (g: Pick<BatteryGame, "players" | "slots">, except: string | null = null): Set<string> =>
  new Set([...screenWords(g)].filter((w) => w !== except).map(initialOf));

/**
 * 이번 스폰의 종류. 직전 급속 뒤 4번째는 반반(rng), 5번째부터는 반드시 급속.
 * 바닥(다른 슬롯)에 이미 급속이 있으면 언제나 일반(동시에 최대 1개).
 */
export const spawnKind = ({ sinceFast, otherFast, rng }: { sinceFast: number; otherFast: boolean; rng: Rng }): BatteryKind => {
  if (otherFast) return "normal";
  const nth = sinceFast + 1;
  if (nth >= 5) return "fast";
  if (nth === 4) return rng() < 0.5 ? "fast" : "normal";
  return "normal";
};

const remember = <T>(list: readonly T[], item: T, max: number): T[] => [...list, item].slice(-max);

// ---------------------------------------------------------------------------
// 판 만들기

export const createBatteryGame = ({
  game,
  hostId,
  startAt,
  roster,
  rng,
  mapId = "desk",
  wordPacks = DEFAULT_BATTERY_WORD_PACKS,
}: {
  game: number;
  hostId: string;
  startAt: number;
  roster: readonly RosterEntry[];
  rng: Rng;
  /** 아레나 배경 맵. 없으면 기본 맵(desk) */
  mapId?: BatteryMapId;
  /** 단어 모음(복수 선택). 없으면 기본 일상(daily) */
  wordPacks?: readonly BatteryWordPackId[];
}): BatteryGame => {
  const packs = normalizeBatteryWordPacks(wordPacks);
  const pool = getBatteryWordPool(packs);
  const used = new Set<string>();
  const initials = new Set<string>();
  const take = () => {
    const word = pickFreshWord(used, initials, rng, pool);
    used.add(word);
    initials.add(initialOf(word));
    return word;
  };
  const players = roster.slice(0, MAX_PLAYERS).map(
    (r, order): BatteryPlayer => ({
      playerId: r.playerId,
      nickname: r.nickname,
      character: r.character,
      order,
      battery: START_BATTERY,
      attackWord: take(),
      eliminatedAt: null,
      left: false,
      attacks: 0,
      pickups: 0,
    }),
  );
  const slot = (slotId: SlotId): FloorSlot => ({ slotId, spawnId: slotId + 1, word: take(), kind: "normal", respawnAt: null });
  return {
    game,
    hostId,
    mapId,
    wordPacks: packs,
    startAt,
    version: 0,
    drains: 0,
    players,
    slots: [slot(0), slot(1)],
    spawnCount: 2,
    sinceFast: 2,
    recentWords: [],
    recentPickups: [],
    recentActions: [],
    winnerId: null,
    endedAt: null,
    endReason: null,
  };
};

// ---------------------------------------------------------------------------
// 끝내기

/** 생존자 사이 순서: 배터리 많은 순 → 활동 많은 순 → 입장 순 */
const byStanding = (a: BatteryPlayer, b: BatteryPlayer): number => b.battery - a.battery || activity(b) - activity(a) || a.order - b.order;

/** 탈락자 사이 순서: 이탈 탈락은 맨 아래 → 늦게 탈락한 순 → 활동 많은 순 → 입장 순 */
const byElimination = (a: BatteryPlayer, b: BatteryPlayer): number =>
  Number(a.left) - Number(b.left) || (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0) || activity(b) - activity(a) || a.order - b.order;

const end = (g: BatteryGame, at: number, reason: EndReason, winnerId: string | null): BatteryGame => ({
  ...g,
  endedAt: at,
  endReason: reason,
  winnerId,
});

/** 생존자가 1명 이하면 끝낸다 */
const checkSurvival = (g: BatteryGame, at: number): BatteryGame => {
  const alive = g.players.filter(isAlive);
  if (alive.length > 1) return g;
  return alive.length === 1 ? end(g, at, "survival", alive[0].playerId) : end(g, at, "wipeout", null);
};

/** 행동을 최근 행동 끝에 붙인다(seq 는 직전 행동 + 1) */
const record = (g: BatteryGame, action: Omit<ActionRecord, "seq">): ActionRecord[] =>
  remember(g.recentActions, { seq: (g.recentActions.at(-1)?.seq ?? 0) + 1, ...action }, RECENT_ACTIONS_MAX);

const drainedOut = (p: BatteryPlayer, at: number): BatteryPlayer => ({ ...p, battery: 0, eliminatedAt: at, attackWord: null });

/** 탈락하며 사라진 공격 단어들을 최근 단어에 넣는다 */
const retireWords = (g: BatteryGame, words: readonly (string | null)[]): string[] =>
  words.reduce<string[]>((list, w) => (w ? remember(list, w, RECENT_WORDS_MAX) : list), g.recentWords);

// ---------------------------------------------------------------------------
// 자연 방전 · 시간 제한

const drainOnce = (g: BatteryGame, at: number): BatteryGame => {
  const gone: (string | null)[] = [];
  const players = g.players.map((p) => {
    if (!isAlive(p)) return p;
    if (p.battery - 1 > 0) return { ...p, battery: p.battery - 1 };
    gone.push(p.attackWord);
    return drainedOut(p, at);
  });
  const recentActions = record(g, { kind: "drain", actorId: null, targetId: null, slotId: null, delta: -1, batteryKind: null, word: null, at });
  return checkSurvival({ ...g, players, drains: g.drains + 1, recentWords: retireWords(g, gone), recentActions }, at);
};

/** now 까지 밀린 방전과 시간 제한을 적용한다. 바뀐 게 없으면 같은 객체 */
export const advanceGame = (g: BatteryGame, now: number): BatteryGame => {
  if (g.endedAt !== null) return g;
  let next = g;
  const limitAt = g.startAt + GAME_LIMIT_MS;
  const due = drainsDue(Math.min(now, limitAt) - g.startAt);
  while (next.endedAt === null && next.drains < due) next = drainOnce(next, g.startAt + DRAIN_TIMES_MS[next.drains]);
  if (next.endedAt === null && now >= limitAt) {
    const best = next.players.filter(isAlive).sort(byStanding)[0];
    next = end(next, limitAt, "timeout", best?.playerId ?? null);
  }
  return next === g ? g : { ...next, version: g.version + 1 };
};

// ---------------------------------------------------------------------------
// 리스폰

const spawnInto = (g: BatteryGame, slotId: SlotId, rng: Rng): BatteryGame => {
  const word = pickFreshWord(blockedWords(g), screenInitials(g), rng, getBatteryWordPool(g.wordPacks));
  const other = g.slots[slotId === 0 ? 1 : 0];
  const kind = spawnKind({ sinceFast: g.sinceFast, otherFast: other.word !== null && other.kind === "fast", rng });
  const spawnId = g.spawnCount + 1;
  const slot: FloorSlot = { slotId, spawnId, word, kind, respawnAt: null };
  const slots: [FloorSlot, FloorSlot] = slotId === 0 ? [slot, g.slots[1]] : [g.slots[0], slot];
  return { ...g, slots, spawnCount: spawnId, sinceFast: kind === "fast" ? 0 : g.sinceFast + 1 };
};

/** 비운 지 RESPAWN_MS 가 지난 바닥 슬롯에 새 배터리를 떨어뜨린다. 끝난 판·바뀐 게 없으면 같은 객체 */
export const tickRespawns = (g: BatteryGame, now: number, rng: Rng): BatteryGame => {
  if (g.endedAt !== null) return g;
  let next = g;
  for (const slot of g.slots) {
    if (slot.word === null && slot.respawnAt !== null && slot.respawnAt <= now) next = spawnInto(next, slot.slotId, rng);
  }
  return next === g ? g : { ...next, version: g.version + 1 };
};

// ---------------------------------------------------------------------------
// 이탈

/**
 * 방장: 경기 중 나간 참가자들을 탈락시킨다(0칸, 단어 제거, 이탈 표시). 밀린 방전을 먼저 적용하고 생존자 수를 확인한다.
 * 방장 본인·이미 탈락한 사람·모르는 사람은 무시. 바뀐 게 없으면 같은 객체
 */
export const dropLeavers = (g: BatteryGame, leaverIds: readonly string[], at: number): BatteryGame => {
  if (g.endedAt !== null) return g;
  const current = advanceGame(g, at);
  if (current.endedAt !== null) return current;
  const drop = (p: BatteryPlayer): boolean => isAlive(p) && p.playerId !== g.hostId && leaverIds.includes(p.playerId);
  const leaving = current.players.filter(drop);
  if (leaving.length === 0) return current;
  const players = current.players.map((p) => (drop(p) ? { ...drainedOut(p, at), left: true } : p));
  const recentWords = retireWords(current, leaving.map((p) => p.attackWord));
  const next = checkSurvival({ ...current, players, recentWords }, at);
  return { ...next, version: current.version + 1 };
};

// ---------------------------------------------------------------------------
// 청구

export type ClaimInput =
  | { playerId: string; kind: "attack"; targetId: string; word: string }
  | { playerId: string; kind: "floor"; slotId: SlotId; spawnId: number; word: string };

export type ClaimResult =
  | { ok: true; game: BatteryGame }
  /** 바닥 배터리를 남이 먼저 주웠어요(byId 가 주운 사람) */
  | { ok: false; reason: "stolen"; byId: string }
  /** late: 이미 바뀐 단어·끝난 판(그 사람에게만 알린다). invalid: 받을 수 없는 청구(조용히 버린다) */
  | { ok: false; reason: "late" | "invalid" };

const LATE: ClaimResult = { ok: false, reason: "late" };
const INVALID: ClaimResult = { ok: false, reason: "invalid" };

const replacePlayer = (g: BatteryGame, playerId: string, f: (p: BatteryPlayer) => BatteryPlayer): BatteryGame => ({
  ...g,
  players: g.players.map((p) => (p.playerId === playerId ? f(p) : p)),
});

const attack = (g: BatteryGame, by: string, target: BatteryPlayer, at: number, rng: Rng): BatteryGame => {
  const word = target.attackWord as string;
  const recentActions = record(g, { kind: "attack", actorId: by, targetId: target.playerId, slotId: null, delta: -1, batteryKind: null, word, at });
  let next: BatteryGame = { ...replacePlayer(g, by, (p) => ({ ...p, attacks: p.attacks + 1 })), recentActions, recentWords: remember(g.recentWords, word, RECENT_WORDS_MAX) };
  if (target.battery - 1 <= 0) {
    next = replacePlayer(next, target.playerId, (p) => drainedOut(p, at));
    return checkSurvival(next, at);
  }
  // 새 단어는 바꾸기 전 단어(최근 단어에 들어감)와 화면 단어를 모두 피하고, 남는 화면 단어와 첫 초성이 겹치지 않게
  const fresh = pickFreshWord(blockedWords(next), screenInitials(next, word), rng, getBatteryWordPool(next.wordPacks));
  return replacePlayer(next, target.playerId, (p) => ({ ...p, battery: p.battery - 1, attackWord: fresh }));
};

const pickup = (g: BatteryGame, me: BatteryPlayer, slot: FloorSlot, at: number): BatteryGame => {
  const kind = slot.kind ?? "normal";
  const delta = BATTERY_DELTA[kind];
  const battery = Math.min(FULL_BATTERY, me.battery + delta);
  const empty: FloorSlot = { slotId: slot.slotId, spawnId: slot.spawnId, word: null, kind: null, respawnAt: at + RESPAWN_MS };
  const slots: [FloorSlot, FloorSlot] = slot.slotId === 0 ? [empty, g.slots[1]] : [g.slots[0], empty];
  const recentActions = record(g, {
    kind: "pickup",
    actorId: me.playerId,
    targetId: me.playerId,
    slotId: slot.slotId,
    delta,
    batteryKind: kind,
    word: slot.word,
    at,
  });
  const next: BatteryGame = {
    ...replacePlayer(g, me.playerId, (p) => ({ ...p, battery, pickups: p.pickups + 1 })),
    slots,
    recentActions,
    recentWords: remember(g.recentWords, slot.word as string, RECENT_WORDS_MAX),
    recentPickups: remember(g.recentPickups, { slotId: slot.slotId, spawnId: slot.spawnId, byId: me.playerId, at }, RECENT_PICKUPS_MAX),
  };
  return battery >= FULL_BATTERY ? end(next, at, "full", me.playerId) : next;
};

const judgeAttack = (g: BatteryGame, me: BatteryPlayer, claim: Extract<ClaimInput, { kind: "attack" }>, at: number, rng: Rng): ClaimResult => {
  if (claim.targetId === me.playerId) return INVALID;
  const target = playerOf(g, claim.targetId);
  if (!target) return INVALID;
  if (!isAlive(target) || target.attackWord !== claim.word) return LATE;
  return { ok: true, game: attack(g, me.playerId, target, at, rng) };
};

const judgeFloor = (g: BatteryGame, me: BatteryPlayer, claim: Extract<ClaimInput, { kind: "floor" }>, at: number): ClaimResult => {
  const slot = g.slots[claim.slotId];
  if (slot.word !== null && slot.spawnId === claim.spawnId && slot.word === claim.word) return { ok: true, game: pickup(g, me, slot, at) };
  const taken = g.recentPickups.find((r) => r.slotId === claim.slotId && r.spawnId === claim.spawnId);
  if (!taken) return LATE;
  // 내가 이미 주운 배터리를 다시 보낸 것(중복 전송)은 조용히 버린다
  return taken.byId === me.playerId ? INVALID : { ok: false, reason: "stolen", byId: taken.byId };
};

/**
 * 방장이 도착 순서대로 부른다. 밀린 방전을 먼저 적용한 뒤 판정한다.
 * 성공하면 버전이 오른 새 상태.
 */
export const applyClaim = (g: BatteryGame, claim: ClaimInput, now: number, rng: Rng): ClaimResult => {
  if (now < g.startAt || !isBatteryWord(claim.word)) return INVALID;
  if (!playerOf(g, claim.playerId)) return INVALID;
  const current = advanceGame(g, now);
  if (current.endedAt !== null) return LATE;
  const me = playerOf(current, claim.playerId);
  if (!me || !isAlive(me)) return INVALID;
  const result = claim.kind === "attack" ? judgeAttack(current, me, claim, now, rng) : judgeFloor(current, me, claim, now);
  return result.ok ? { ok: true, game: { ...result.game, version: current.version + 1 } } : result;
};

// ---------------------------------------------------------------------------
// 순위

/** 승자 1위 → 생존자(배터리 → 활동) → 탈락자(늦게 탈락 → 활동 → 입장) → 이탈자 */
export const rankPlayers = (g: BatteryGame): BatteryPlayer[] => {
  const winner = g.winnerId ? playerOf(g, g.winnerId) : undefined;
  const rest = g.players.filter((p) => p !== winner);
  const alive = rest.filter(isAlive).sort(byStanding);
  const out = rest.filter((p) => !isAlive(p)).sort(byElimination);
  return [...(winner ? [winner] : []), ...alive, ...out];
};
