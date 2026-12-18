/**
 * 배터리 쟁탈전 방 상태 (순수). 모든 클라이언트가 같은 리듀서를 쓰고, 방장만 엔진(engine.ts)으로 판을 바꿔 state 를 보낸다.
 *
 * - 방장: 경기 중에는 그 판의 hostId, 아니면 presence 에서 가장 먼저 들어온 사람(joinedAt → playerId).
 * - 정원 4명: 5번째부터는 "가득 참".
 * - 판 상태는 판 번호가 크거나, 같은 판에서 버전이 오른 것만 받는다(오래된 state·중복 start 무시).
 * - 방장 교대는 경기 중에는 하지 않는다: 방장이 presence 에서 HOST_GONE_GRACE_MS 넘게 사라지면 종료 안내.
 *   그 판이 끝나기 전에 방장이 다시 나타나면 안내를 풀고 이어서 한다(sync 로 최신 상태를 다시 받는다).
 * - start/state/stolen/late 는 지금 방장(hostOfRoom)이 보낸 것만 받는다(다른 참가자가 가짜 판을 끼워 넣지 못하게).
 * - intent(아레나 연출용)는 방장이 아니라 각 참가자가 직접 보낸다. 현재 판의 살아 있는 참가자가 보낸 더 새 seq 만 저장하고(lib/battery/intent.ts),
 *   새 판으로 바뀌면 비운다.
 * - 일반 참가자가 경기 중 PLAYER_GONE_GRACE_MS 넘게 사라지면 방장이 이탈 탈락시킨다(stepLeavers → engine.dropLeavers).
 */
import { DEFAULT_CHARACTER } from "@/lib/characters";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { pickRandomBatteryMap } from "./maps";
import { DEFAULT_BATTERY_WORD_PACKS, normalizeBatteryWordPacks, type BatteryWordPackId } from "./words";
import {
  COUNTDOWN_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  advanceGame,
  applyClaim,
  createBatteryGame,
  isAlive,
  nextDrainInfo,
  playerOf,
  tickRespawns,
  type BatteryGame,
  type BatteryKind,
  type Rng,
  type RosterEntry,
  type SlotId,
} from "./engine";
import { receiveIntent, type IntentStore } from "./intent";
import type { BatteryClaimEvent, BatteryEvent } from "./protocol";

/** 방장이 이만큼 사라져 있으면 경기를 끝난 것으로 본다(잠깐의 재연결은 기다린다) */
export const HOST_GONE_GRACE_MS = 5_000;
/** 일반 참가자가 이만큼 사라져 있으면 방장이 이탈 탈락시킨다 */
export const PLAYER_GONE_GRACE_MS = 5_000;
/** "채갔어요!" / "한 발 늦었어요!" 를 보여 주는 시간 */
export const LATE_SHOW_MS = 1_000;
export const BATTERY_START_RESEND_INTERVAL_MS = 1_000;
export const BATTERY_START_RESEND_MAX = 15;

export interface LateNotice {
  kind: "stolen" | "late";
  /** stolen 이면 먼저 주운 사람 */
  byId: string | null;
  word: string;
  /** 받은 시각(내 시계) */
  at: number;
}

export interface BatteryRoomState {
  meId: string;
  /** 입장 순으로 정렬한 접속자 */
  members: PresenceMeta[];
  game: BatteryGame | null;
  /** 내 시계 - 방장 시계(표시용 추정치) */
  clockOffset: number;
  /** 나에게 온 마지막 "채갔어요/늦었어요" */
  late: LateNotice | null;
  /** 경기 중 방장이 사라진 시각(내 시계) */
  hostAbsentSince: number | null;
  /** 방장이 나가서 끝난 판 번호 */
  hostLeftGame: number | null;
  /** 다른 참가자들이 보낸 마지막 intent(playerId → 목표·진행률) */
  intents: IntentStore;
}

export type BatteryRoomAction =
  | { type: "presence"; members: PresenceMeta[]; now: number }
  | { type: "event"; event: BatteryEvent; now: number }
  | { type: "tick"; now: number };

export const createBatteryRoomState = (meId: string): BatteryRoomState => ({
  meId,
  members: [],
  game: null,
  clockOffset: 0,
  late: null,
  hostAbsentSince: null,
  hostLeftGame: null,
  intents: {},
});

const byArrival = (a: PresenceMeta, b: PresenceMeta): number =>
  a.joinedAt - b.joinedAt || (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0);

/** 같은 사람이 여러 번 오면(탭 여러 개 등) 하나만 */
const sortMembers = (members: readonly PresenceMeta[]): PresenceMeta[] => {
  const seen = new Set<string>();
  return [...members].sort(byArrival).filter((m) => (seen.has(m.playerId) ? false : (seen.add(m.playerId), true)));
};

// ---------------------------------------------------------------------------
// 고르기

/** 아직 끝나지 않은 판(방장이 나가서 끝난 판 제외) */
const activeGame = (s: BatteryRoomState): BatteryGame | null =>
  s.game && s.game.endedAt === null && s.hostLeftGame !== s.game.game ? s.game : null;

export const hostOfRoom = (s: BatteryRoomState): string | null => activeGame(s)?.hostId ?? s.members[0]?.playerId ?? null;

export const isRoomHost = (s: BatteryRoomState): boolean => hostOfRoom(s) === s.meId;

export type BatteryRoomStatus = "connecting" | "joined" | "full";

export const batteryRoomStatus = (s: BatteryRoomState): BatteryRoomStatus => {
  const index = s.members.findIndex((m) => m.playerId === s.meId);
  if (index < 0) return "connecting";
  return index >= MAX_PLAYERS ? "full" : "joined";
};

/** 이 방에서 함께하는 사람(먼저 온 4명) */
export const seatedMembers = (s: BatteryRoomState): PresenceMeta[] => s.members.slice(0, MAX_PLAYERS);

export const rosterOf = (s: BatteryRoomState): RosterEntry[] =>
  seatedMembers(s).map((m) => ({ playerId: m.playerId, nickname: m.nickname, character: m.character ?? DEFAULT_CHARACTER }));

export const canStartBattery = (s: BatteryRoomState): boolean =>
  isRoomHost(s) && activeGame(s) === null && seatedMembers(s).length >= MIN_PLAYERS && batteryRoomStatus(s) === "joined";

export type BatteryPhase = "waiting" | "countdown" | "playing" | "watching" | "finished" | "hostLeft";

/** hostNow: 방장 시계 기준 지금(localNow - clockOffset) */
export const batteryPhase = (s: BatteryRoomState, hostNow: number): BatteryPhase => {
  const g = s.game;
  if (!g) return "waiting";
  if (s.hostLeftGame === g.game) return "hostLeft";
  if (g.endedAt !== null) return "finished";
  if (!playerOf(g, s.meId)) return "watching";
  return hostNow < g.startAt ? "countdown" : "playing";
};

export const hostNowOf = (s: BatteryRoomState, localNow: number): number => localNow - s.clockOffset;

export const showLate = (s: BatteryRoomState, now: number): boolean => s.late !== null && now - s.late.at < LATE_SHOW_MS;

export interface MyTargets {
  /** 내가 칠 수 있는 상대들의 공격 단어 */
  attacks: { playerId: string; word: string }[];
  /** 바닥에 있는 배터리(빈 슬롯 제외) */
  floors: { slotId: SlotId; spawnId: number; word: string; kind: BatteryKind }[];
  /** 칠 수 있는 단어 전부 */
  words: string[];
}

const NO_TARGETS: MyTargets = { attacks: [], floors: [], words: [] };

export const myTargets = (s: BatteryRoomState): MyTargets => {
  const g = s.game;
  const me = g && playerOf(g, s.meId);
  if (!g || !me || !isAlive(me) || g.endedAt !== null) return NO_TARGETS;
  const attacks = g.players.flatMap((p) =>
    p.playerId !== s.meId && isAlive(p) && p.attackWord !== null ? [{ playerId: p.playerId, word: p.attackWord }] : [],
  );
  const floors = g.slots.flatMap((slot) =>
    slot.word !== null ? [{ slotId: slot.slotId, spawnId: slot.spawnId, word: slot.word, kind: slot.kind ?? ("normal" as const) }] : [],
  );
  return { attacks, floors, words: [...attacks.map((a) => a.word), ...floors.map((f) => f.word)] };
};

/** 끝낸 단어 → 방장에게 보낼 claim(공격이면 targetId, 바닥이면 slotId + spawnId). 칠 수 없는 단어면 null */
export const claimFor = (s: BatteryRoomState, word: string): BatteryClaimEvent | null => {
  const g = s.game;
  if (!g) return null;
  const targets = myTargets(s);
  const base = { type: "claim" as const, playerId: s.meId, game: g.game, word };
  const attack = targets.attacks.find((a) => a.word === word);
  if (attack) return { ...base, kind: "attack", targetId: attack.playerId };
  const floor = targets.floors.find((f) => f.word === word);
  if (floor) return { ...base, kind: "floor", slotId: floor.slotId, spawnId: floor.spawnId };
  return null;
};

/** 다음 방전(또는 시간 제한)까지 남은 초(올림). 시작 전에는 첫 방전까지 */
export const drainCountdown = (g: BatteryGame, hostNow: number): { kind: "drain" | "limit"; seconds: number } => {
  const next = nextDrainInfo(Math.max(0, hostNow - g.startAt));
  return { kind: next.kind, seconds: Math.ceil(next.ms / 1000) };
};

export const newMemberIds = (prevIds: readonly string[], members: readonly PresenceMeta[]): string[] =>
  members.map((m) => m.playerId).filter((id) => !prevIds.includes(id));

// ---------------------------------------------------------------------------
// 리듀서

/** 판 번호가 크거나, 같은 판에서 버전이 오른 상태만 받는다 */
export const acceptsSnapshot = (cur: BatteryGame | null, next: BatteryGame): boolean =>
  !cur || next.game > cur.game || (next.game === cur.game && next.version > cur.version);

/** 방장이 나가서 끝났다고 본 판의 방장이 (판이 끝나기 전에) 다시 보이는지 */
const hostCameBack = (s: BatteryRoomState): boolean => {
  const g = s.game;
  return g !== null && s.hostLeftGame === g.game && g.endedAt === null && g.hostId !== s.meId && s.members.some((m) => m.playerId === g.hostId);
};

/** 경기 중 방장이 보이는지 살피고, 오래 안 보이면 종료로 표시. 다시 보이면 표시를 푼다 */
const watchHost = (s: BatteryRoomState, now: number): BatteryRoomState => {
  if (hostCameBack(s)) return { ...s, hostLeftGame: null, hostAbsentSince: null };
  const g = activeGame(s);
  if (!g || g.hostId === s.meId) return s.hostAbsentSince === null ? s : { ...s, hostAbsentSince: null };
  const present = s.members.some((m) => m.playerId === g.hostId);
  if (present) return s.hostAbsentSince === null ? s : { ...s, hostAbsentSince: null };
  const since = s.hostAbsentSince ?? now;
  if (now - since >= HOST_GONE_GRACE_MS) return { ...s, hostAbsentSince: null, hostLeftGame: g.game };
  return since === s.hostAbsentSince ? s : { ...s, hostAbsentSince: since };
};

/** start/state/stolen/late 를 보낸 사람이 지금 방장인지(presence 가 비어 있으면 아직 모른다 → 받지 않는다) */
export const fromRoomHost = (s: BatteryRoomState, event: BatteryEvent): boolean => {
  const host = hostOfRoom(s);
  return host !== null && event.playerId === host;
};

/** 받을 판 상태인지: 방장이 보냈고, 더 새 상태 */
export const acceptsBatterySnapshot = (s: BatteryRoomState, event: Extract<BatteryEvent, { type: "start" | "state" }>): boolean =>
  fromRoomHost(s, event) && acceptsSnapshot(s.game, event.snapshot);

const onEvent = (s: BatteryRoomState, event: BatteryEvent, now: number): BatteryRoomState => {
  switch (event.type) {
    case "start":
    case "state":
      if (!acceptsBatterySnapshot(s, event)) return s;
      return watchHost(
        {
          ...s,
          game: event.snapshot,
          clockOffset: now - event.sentAt,
          hostAbsentSince: null,
          intents: s.game?.game === event.snapshot.game ? s.intents : {},
        },
        now,
      );
    case "intent": {
      const intents = receiveIntent(s.intents, event, now, s.game, s.meId);
      return intents === s.intents ? s : { ...s, intents };
    }
    case "stolen":
      return event.to === s.meId && fromRoomHost(s, event) ? { ...s, late: { kind: "stolen", byId: event.byId, word: event.word, at: now } } : s;
    case "late":
      return event.to === s.meId && fromRoomHost(s, event) ? { ...s, late: { kind: "late", byId: null, word: event.word, at: now } } : s;
    default:
      return s;
  }
};

export const batteryRoomReducer = (s: BatteryRoomState, action: BatteryRoomAction): BatteryRoomState => {
  switch (action.type) {
    case "presence":
      return watchHost({ ...s, members: sortMembers(action.members) }, action.now);
    case "event":
      return onEvent(s, action.event, action.now);
    case "tick":
      return watchHost(s, action.now);
  }
};

// ---------------------------------------------------------------------------
// 방장: 시작·다시 보내기·다시 하기

export type BatteryStartEvent = Extract<BatteryEvent, { type: "start" }>;

/** 새 판 start. 지난 판 번호 + 1, 먼저 온 4명, 카운트다운 뒤 시작 */
export const buildBatteryStart = (
  s: BatteryRoomState,
  now: number,
  rng: Rng,
  initialWordPacks: readonly BatteryWordPackId[] = DEFAULT_BATTERY_WORD_PACKS,
): BatteryStartEvent => {
  const game = (s.game?.game ?? 0) + 1;
  // 맵은 단어를 고르기 전에 한 번 뽑아, 리매치면 직전 맵을 뺀다
  const mapId = pickRandomBatteryMap(s.game?.mapId, rng);
  const wordPacks = normalizeBatteryWordPacks(s.game?.wordPacks ?? initialWordPacks);
  const snapshot = createBatteryGame({ game, hostId: s.meId, startAt: now + COUNTDOWN_MS, roster: rosterOf(s), rng, mapId, wordPacks });
  return { type: "start", playerId: s.meId, game, sentAt: now, snapshot };
};

export interface PendingBatteryStart {
  event: BatteryStartEvent;
  lastSentAt: number;
  resends: number;
}

export const pendingBatteryStart = (event: BatteryStartEvent, now: number): PendingBatteryStart => ({ event, lastSentAt: now, resends: 0 });

/** 명단에 있고 아직 접속 중인데 presence 의 판 번호가 이 판보다 낮은 사람이 있는지 */
const someoneAwaiting = (s: BatteryRoomState, event: BatteryStartEvent): boolean =>
  event.snapshot.players.some((p) => {
    if (p.playerId === s.meId) return false;
    const meta = s.members.find((m) => m.playerId === p.playerId);
    return meta !== undefined && meta.round < event.game;
  });

/** start 다시 보내기: 받지 못한 참가자가 있는 동안 1초 간격, 최대 15번 */
export const stepBatteryStartResend = (
  s: BatteryRoomState,
  pending: PendingBatteryStart | null,
  now: number,
): { send: boolean; pending: PendingBatteryStart | null } => {
  if (!pending || pending.resends >= BATTERY_START_RESEND_MAX) return { send: false, pending: null };
  const g = activeGame(s);
  if (!g || g.game !== pending.event.game || g.hostId !== s.meId || !someoneAwaiting(s, pending.event)) return { send: false, pending: null };
  if (now - pending.lastSentAt < BATTERY_START_RESEND_INTERVAL_MS) return { send: false, pending };
  return { send: true, pending: { ...pending, lastSentAt: now, resends: pending.resends + 1 } };
};

/** 방장이 "다시 하기" 요청을 받아 새 판을 시작할지 */
export const shouldAcceptRematch = (s: BatteryRoomState, event: Extract<BatteryEvent, { type: "rematch" }>): boolean =>
  s.game !== null && event.game === s.game.game && s.game.endedAt !== null && canStartBattery(s);

export type ClaimResolution = { kind: "state"; game: BatteryGame } | { kind: "stolen"; byId: string } | { kind: "late" } | { kind: "ignore" };

/** 방장: 도착한 claim 하나를 판정(판 번호가 다르면 늦음) */
export const resolveClaim = (g: BatteryGame, claim: BatteryClaimEvent, now: number, rng: Rng): ClaimResolution => {
  if (claim.game !== g.game) return { kind: "late" };
  const r = applyClaim(g, claim, now, rng);
  if (r.ok) return { kind: "state", game: r.game };
  if (r.reason === "stolen") return { kind: "stolen", byId: r.byId };
  return { kind: r.reason === "late" ? "late" : "ignore" };
};

/** 방장 틱: 밀린 방전·시간 제한 + 리스폰. 바뀐 게 없으면 같은 객체 */
export const hostTick = (g: BatteryGame, now: number, rng: Rng): BatteryGame => tickRespawns(advanceGame(g, now), now, rng);

/**
 * 방장의 0.5초 리스폰 타이머 콜백. 타이머를 건 판(scheduledGame)이 아직 진행 중일 때만 새 상태를 돌려준다.
 * 판이 끝났거나(endedAt) 새 판으로 바뀌었거나 바뀐 게 없으면 null — 끝난 뒤 유령 state 를 보내지 않는다.
 */
export const respawnStep = (g: BatteryGame | null, scheduledGame: number, now: number, rng: Rng): BatteryGame | null => {
  if (!g || g.endedAt !== null || g.game !== scheduledGame) return null;
  const next = hostTick(g, now, rng);
  return next === g ? null : next;
};

// ---------------------------------------------------------------------------
// 방장: 나간 참가자 살피기

export interface LeaverWatch {
  game: number;
  /** playerId → presence 에서 처음 사라진 시각(내 시계) */
  since: Readonly<Record<string, number>>;
}

/**
 * 방장: 진행 중인 내 판에서 살아 있는 일반 참가자가 presence 에서 PLAYER_GONE_GRACE_MS 넘게 사라졌는지.
 * 돌아오면 다시 처음부터 센다. 방장 본인·탈락자는 보지 않는다. 판이 끝났거나 방장이 아니면 watch 를 비운다
 */
export const stepLeavers = (
  s: BatteryRoomState,
  watch: LeaverWatch | null,
  now: number,
): { watch: LeaverWatch | null; leavers: string[] } => {
  const g = s.game;
  if (!g || g.endedAt !== null || g.hostId !== s.meId) return { watch: null, leavers: [] };
  const prev = watch && watch.game === g.game ? watch.since : {};
  const present = new Set(s.members.map((m) => m.playerId));
  const since: Record<string, number> = {};
  const leavers: string[] = [];
  for (const p of g.players) {
    if (p.playerId === g.hostId || !isAlive(p) || present.has(p.playerId)) continue;
    const from = prev[p.playerId] ?? now;
    since[p.playerId] = from;
    if (now - from >= PLAYER_GONE_GRACE_MS) leavers.push(p.playerId);
  }
  return { watch: { game: g.game, since }, leavers };
};
