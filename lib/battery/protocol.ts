/**
 * 배터리 쟁탈전 실시간 프로토콜. 채널 `battery:{code}` (대결의 `room:{code}` 와 따로).
 *
 * - presence: 대결과 같은 모양(PresenceMeta, lib/duel/protocol.ts). round = 이 사람이 받은 판 번호, ready 는 쓰지 않는다(false).
 * - broadcast(이벤트 이름 "battery", 종류는 payload.type). 글자 단위 진행률은 보내지 않는다 — 단어를 끝냈을 때만 claim.
 *   start   방장 → 모두: 새 판(시작 시각·단어 배치 포함). 참가자가 받을 때까지 다시 보낸다(lib/battery/room.ts)
 *   state   방장 → 모두: 판 상태(버전이 오른 것만 받는다). 방전·청구·리스폰 처리 뒤, sync 요청·새 접속자에게
 *   claim   참가자 → 방장: 이 단어를 끝냈어요(공격: targetId / 바닥: slotId + spawnId)
 *   stolen  방장 → 한 사람(to): 그 바닥 배터리는 byId 가 먼저 주웠어요
 *   late    방장 → 한 사람(to): 한 발 늦었어요
 *   sync    누구나 → 방장: 지금 상태를 보내 주세요(늦게 들어옴·재접속)
 *   rematch 참가자 → 방장: 다시 해요
 *   intent  참가자 → 모두: 아레나 연출용 "지금 이 목표를 치는 중"(목표 + 0..1 진행률). 방장이 중계하지 않고 각자 직접 보낸다.
 *           판정에는 쓰지 않으며, 180ms 쓰로틀 + 바뀔 때만 보낸다(lib/battery/intent.ts)
 */
import { parseCharacterId } from "@/lib/characters";
import { stripUnsafeChars } from "@/lib/duel/slips";
import {
  FULL_BATTERY,
  MAX_PLAYERS,
  MIN_PLAYERS,
  RECENT_ACTIONS_MAX,
  RECENT_PICKUPS_MAX,
  RECENT_WORDS_MAX,
  type BatteryGame,
  type BatteryKind,
  type BatteryPlayer,
  type EndReason,
  type ActionRecord,
  type FloorSlot,
  type RecentPickup,
  type SlotId,
} from "./engine";
import { DEFAULT_BATTERY_MAP, isBatteryMapId } from "./maps";
import type { IntentTarget } from "./intent";
import { DEFAULT_BATTERY_WORD_PACKS, isBatteryWord, normalizeBatteryWordPacks } from "./words";

type Base = { playerId: string; game: number };

export type BatteryClaimEvent =
  | (Base & { type: "claim"; kind: "attack"; targetId: string; word: string })
  | (Base & { type: "claim"; kind: "floor"; slotId: SlotId; spawnId: number; word: string });

export type BatteryEvent =
  | (Base & { type: "start"; sentAt: number; snapshot: BatteryGame })
  | (Base & { type: "state"; sentAt: number; snapshot: BatteryGame })
  | BatteryClaimEvent
  | (Base & { type: "stolen"; to: string; byId: string; word: string })
  | (Base & { type: "late"; to: string; word: string })
  | (Base & { type: "sync" })
  | (Base & { type: "rematch" })
  | BatteryIntentEvent;

export type BatteryIntentEvent = Base & { type: "intent"; seq: number; target: IntentTarget | null; progress: number };

export const BATTERY_BROADCAST_EVENT = "battery";
export const batteryChannelName = (code: string) => `battery:${code}`;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const int = (v: unknown, min: number, max: number): v is number => num(v) && Number.isInteger(v) && v >= min && v <= max;
const numOrNull = (v: unknown): v is number | null => v === null || num(v);
const wordOrNull = (v: unknown): v is string | null => v === null || isBatteryWord(v);
const isSlotId = (v: unknown): v is SlotId => v === 0 || v === 1;
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (v: unknown): v is T =>
    typeof v === "string" && (values as readonly string[]).includes(v);
const isEndReason = oneOf<EndReason>(["full", "survival", "timeout", "wipeout"]);
const isKind = oneOf<BatteryKind>(["normal", "fast"]);
const isActionKind = oneOf<ActionRecord["kind"]>(["pickup", "attack", "drain"]);
const MAX_COUNT = 1_000_000;

const cleanNickname = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const name = Array.from(stripUnsafeChars(v).trim()).slice(0, 12).join("").trim();
  return name || null;
};

const parsePlayer = (v: unknown): BatteryPlayer | null => {
  if (!isObj(v)) return null;
  const nickname = cleanNickname(v.nickname);
  if (!str(v.playerId) || nickname === null || !int(v.order, 0, MAX_PLAYERS - 1) || !int(v.battery, 0, FULL_BATTERY)) return null;
  if (!wordOrNull(v.attackWord) || !numOrNull(v.eliminatedAt)) return null;
  if (!int(v.attacks, 0, MAX_COUNT) || !int(v.pickups, 0, MAX_COUNT)) return null;
  return {
    playerId: v.playerId,
    nickname,
    character: parseCharacterId(v.character),
    order: v.order,
    battery: v.battery,
    attackWord: v.attackWord,
    eliminatedAt: v.eliminatedAt,
    left: v.left === true,
    attacks: v.attacks,
    pickups: v.pickups,
  };
};

const parseSlot = (v: unknown, slotId: SlotId): FloorSlot | null => {
  if (!isObj(v) || v.slotId !== slotId || !int(v.spawnId, 1, MAX_COUNT) || !wordOrNull(v.word) || !numOrNull(v.respawnAt)) return null;
  const kind = v.kind;
  if (v.word === null ? kind !== null : !isKind(kind)) return null;
  return { slotId, spawnId: v.spawnId, word: v.word, kind: v.word === null ? null : (kind as BatteryKind), respawnAt: v.respawnAt };
};

const parseSlots = (v: unknown): [FloorSlot, FloorSlot] | null => {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const first = parseSlot(v[0], 0);
  const second = parseSlot(v[1], 1);
  if (!first || !second) return null;
  if (first.kind === "fast" && second.kind === "fast") return null;
  return [first, second];
};

const parsePickup = (v: unknown, known: (id: unknown) => id is string): RecentPickup | null => {
  if (!isObj(v) || !isSlotId(v.slotId) || !int(v.spawnId, 1, MAX_COUNT) || !known(v.byId) || !num(v.at)) return null;
  return { slotId: v.slotId, spawnId: v.spawnId, byId: v.byId, at: v.at };
};

const parseAction = (v: unknown, known: (id: unknown) => id is string): ActionRecord | null => {
  if (!isObj(v) || !int(v.seq, 1, MAX_COUNT) || !isActionKind(v.kind) || !int(v.delta, -FULL_BATTERY, FULL_BATTERY) || !num(v.at)) return null;
  const idOrNull = (x: unknown): x is string | null => x === null || known(x);
  if (!idOrNull(v.actorId) || !idOrNull(v.targetId) || !wordOrNull(v.word)) return null;
  if (!(v.slotId === null || isSlotId(v.slotId)) || !(v.batteryKind === null || isKind(v.batteryKind))) return null;
  return {
    seq: v.seq,
    kind: v.kind,
    actorId: v.actorId,
    targetId: v.targetId,
    slotId: v.slotId,
    delta: v.delta,
    batteryKind: v.batteryKind,
    word: v.word,
    at: v.at,
  };
};

const parseList = <T>(v: unknown, max: number, parse: (x: unknown) => T | null): T[] | null => {
  if (!Array.isArray(v) || v.length > max) return null;
  const out: T[] = [];
  for (const raw of v) {
    const item = parse(raw);
    if (item === null) return null;
    out.push(item);
  }
  return out;
};

const allDistinct = (values: readonly string[]): boolean => new Set(values).size === values.length;

/** 판 상태 검증. 신뢰할 수 없는 입력이므로 모든 필드와 서로의 관계(중복·참가자)를 확인한다 */
export const parseBatteryGame = (v: unknown): BatteryGame | null => {
  if (!isObj(v)) return null;
  const players = parseList(v.players, MAX_PLAYERS, parsePlayer);
  if (!players || players.length < MIN_PLAYERS) return null;
  if (!int(v.game, 1, MAX_COUNT) || !str(v.hostId) || !num(v.startAt) || !int(v.version, 0, MAX_COUNT) || !int(v.drains, 0, 1000)) return null;
  if (!int(v.spawnCount, 2, MAX_COUNT) || !int(v.sinceFast, 0, MAX_COUNT)) return null;
  const slots = parseSlots(v.slots);
  if (!slots || slots.some((s) => s.spawnId > (v.spawnCount as number))) return null;

  const ids = players.map((p) => p.playerId);
  const words = [...players.map((p) => p.attackWord), ...slots.map((s) => s.word)].filter((w): w is string => w !== null);
  if (!allDistinct(ids) || !allDistinct(words)) return null;
  const known = (id: unknown): id is string => typeof id === "string" && ids.includes(id);

  const recentWords = parseList(v.recentWords, RECENT_WORDS_MAX, (w) => (isBatteryWord(w) ? w : null));
  const recentPickups = parseList(v.recentPickups, RECENT_PICKUPS_MAX, (x) => parsePickup(x, known));
  if (!recentWords || !recentPickups) return null;
  const recentActions = parseList(v.recentActions, RECENT_ACTIONS_MAX, (x) => parseAction(x, known));
  if (!recentActions || !recentActions.every((a, i) => i === 0 || a.seq > recentActions[i - 1].seq)) return null;

  const { winnerId, endedAt, endReason } = v;
  if (!(winnerId === null || known(winnerId)) || !numOrNull(endedAt) || !(endReason === null || isEndReason(endReason))) return null;
  return {
    game: v.game,
    hostId: v.hostId,
    mapId: isBatteryMapId(v.mapId) ? v.mapId : DEFAULT_BATTERY_MAP,
    wordPacks: Array.isArray(v.wordPacks) ? normalizeBatteryWordPacks(v.wordPacks) : [...DEFAULT_BATTERY_WORD_PACKS],
    startAt: v.startAt,
    version: v.version,
    drains: v.drains,
    players,
    slots,
    spawnCount: v.spawnCount,
    sinceFast: v.sinceFast,
    recentWords,
    recentPickups,
    recentActions,
    winnerId,
    endedAt,
    endReason,
  };
};

const parseClaim = (v: Obj, base: Base): BatteryClaimEvent | null => {
  if (!isBatteryWord(v.word)) return null;
  if (v.kind === "attack") return str(v.targetId) ? { type: "claim", ...base, kind: "attack", targetId: v.targetId, word: v.word } : null;
  if (v.kind === "floor") {
    return isSlotId(v.slotId) && int(v.spawnId, 1, MAX_COUNT)
      ? { type: "claim", ...base, kind: "floor", slotId: v.slotId, spawnId: v.spawnId, word: v.word }
      : null;
  }
  return null;
};

const parseIntentTarget = (v: unknown): IntentTarget | null | undefined => {
  if (v === null) return null;
  if (!isObj(v)) return undefined;
  if (v.kind === "attack") return str(v.targetId) ? { kind: "attack", targetId: v.targetId } : undefined;
  if (v.kind === "floor") return isSlotId(v.slotId) && int(v.spawnId, 1, MAX_COUNT) ? { kind: "floor", slotId: v.slotId, spawnId: v.spawnId } : undefined;
  return undefined;
};

/** intent: 목표가 없으면 진행률은 0 으로 맞춘다. 알 수 없는 목표 모양은 버린다(undefined) */
const parseIntent = (v: Obj, base: Base): BatteryIntentEvent | null => {
  const target = parseIntentTarget(v.target);
  if (target === undefined || !int(v.seq, 0, Number.MAX_SAFE_INTEGER) || !num(v.progress) || v.progress < 0 || v.progress > 1) return null;
  return { type: "intent", ...base, seq: v.seq, target, progress: target === null ? 0 : v.progress };
};

/** broadcast 페이로드 검증 */
export const parseBatteryEvent = (v: unknown): BatteryEvent | null => {
  if (!isObj(v) || !str(v.playerId) || !int(v.game, 0, MAX_COUNT)) return null;
  const base: Base = { playerId: v.playerId, game: v.game };
  switch (v.type) {
    case "start":
    case "state": {
      if (!num(v.sentAt)) return null;
      const snapshot = parseBatteryGame(v.snapshot);
      // 판 상태는 그 판의 방장만 보낸다
      if (!snapshot || snapshot.game !== base.game || snapshot.hostId !== base.playerId) return null;
      return { type: v.type, ...base, sentAt: v.sentAt, snapshot };
    }
    case "claim":
      return parseClaim(v, base);
    case "stolen":
      return str(v.to) && str(v.byId) && isBatteryWord(v.word) ? { type: "stolen", ...base, to: v.to, byId: v.byId, word: v.word } : null;
    case "late":
      return str(v.to) && isBatteryWord(v.word) ? { type: "late", ...base, to: v.to, word: v.word } : null;
    case "sync":
      return { type: "sync", ...base };
    case "rematch":
      return { type: "rematch", ...base };
    case "intent":
      return parseIntent(v, base);
    default:
      return null;
  }
};
