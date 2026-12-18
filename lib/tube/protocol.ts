/**
 * 튜브 대전 실시간 프로토콜. 채널 `tube:{code}` (대결의 `room:{code}` 와 따로).
 *
 * - presence: 대결과 같은 모양(PresenceMeta, lib/duel/protocol.ts). round = 이 사람이 받은 판 번호, ready 는 쓰지 않는다(false).
 * - broadcast(이벤트 이름 "tube", 종류는 payload.type). 글자 단위 진행률은 보내지 않는다 — 단어를 끝냈을 때만 claim.
 *   start   방장 → 모두: 새 판(시작 시각·단어 배치 포함). 참가자가 받을 때까지 다시 보낸다(lib/tube/room.ts)
 *   state   방장 → 모두: 판 상태(버전이 오른 것만 받는다). 침몰·청구 처리 뒤, sync 요청·새 접속자에게
 *   claim   참가자 → 방장: 이 단어를 끝냈어요
 *   late    방장 → 한 사람(to): 한 발 늦었어요
 *   sync    누구나 → 방장: 지금 상태를 보내 주세요(늦게 들어옴·재접속)
 *   rematch 참가자 → 방장: 다시 해요
 */
import { parseCharacterId } from "@/lib/characters";
import { stripUnsafeChars } from "@/lib/duel/slips";
import { MAX_PLAYERS, MIN_PLAYERS, WIN_TUBES, type EndReason, type TubeGame, type TubePlayer } from "./engine";
import { isTubeWord } from "./words";

export type TubeEvent =
  | { type: "start"; playerId: string; game: number; sentAt: number; snapshot: TubeGame }
  | { type: "state"; playerId: string; game: number; sentAt: number; snapshot: TubeGame }
  | { type: "claim"; playerId: string; game: number; word: string }
  | { type: "late"; playerId: string; game: number; to: string; word: string }
  | { type: "sync"; playerId: string; game: number }
  | { type: "rematch"; playerId: string; game: number };

export const TUBE_BROADCAST_EVENT = "tube";
export const tubeChannelName = (code: string) => `tube:${code}`;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const int = (v: unknown, min: number, max: number): v is number => num(v) && Number.isInteger(v) && v >= min && v <= max;
const wordOrNull = (v: unknown): v is string | null => v === null || isTubeWord(v);
const END_REASONS: readonly EndReason[] = ["rescue", "survival", "timeout", "wipeout"];
const isEndReason = (v: unknown): v is EndReason => typeof v === "string" && (END_REASONS as readonly string[]).includes(v);

const cleanNickname = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const name = Array.from(stripUnsafeChars(v).trim()).slice(0, 12).join("").trim();
  return name || null;
};

const parsePlayer = (v: unknown): TubePlayer | null => {
  if (!isObj(v)) return null;
  const nickname = cleanNickname(v.nickname);
  if (!str(v.playerId) || nickname === null || !int(v.order, 0, MAX_PLAYERS - 1) || !int(v.tubes, 0, WIN_TUBES)) return null;
  if (!wordOrNull(v.attackWord) || !wordOrNull(v.healWord)) return null;
  if (!(v.eliminatedAt === null || num(v.eliminatedAt))) return null;
  if (!int(v.attacks, 0, 100_000) || !int(v.heals, 0, 100_000)) return null;
  return {
    playerId: v.playerId,
    nickname,
    character: parseCharacterId(v.character),
    order: v.order,
    tubes: v.tubes,
    attackWord: v.attackWord,
    healWord: v.healWord,
    eliminatedAt: v.eliminatedAt,
    left: v.left === true,
    attacks: v.attacks,
    heals: v.heals,
  };
};

const allDistinct = (values: readonly string[]): boolean => new Set(values).size === values.length;

/** 판 상태 검증. 신뢰할 수 없는 입력이므로 모든 필드와 서로의 관계(중복·참가자)를 확인한다 */
export const parseTubeGame = (v: unknown): TubeGame | null => {
  if (!isObj(v) || !Array.isArray(v.players)) return null;
  if (v.players.length < MIN_PLAYERS || v.players.length > MAX_PLAYERS) return null;
  if (!int(v.game, 1, 1_000_000) || !str(v.hostId) || !num(v.startAt) || !int(v.version, 0, 1_000_000) || !int(v.sinks, 0, 1000)) return null;
  const players: TubePlayer[] = [];
  for (const raw of v.players) {
    const p = parsePlayer(raw);
    if (!p) return null;
    players.push(p);
  }
  const ids = players.map((p) => p.playerId);
  const words = players.flatMap((p) => [p.attackWord, p.healWord]).filter((w): w is string => w !== null);
  if (!allDistinct(ids) || !allDistinct(words)) return null;
  const known = (id: unknown): id is string => typeof id === "string" && ids.includes(id);

  const { winnerId, endedAt, endReason, lastBlow } = v;
  if (!(winnerId === null || known(winnerId))) return null;
  if (!(endedAt === null || num(endedAt))) return null;
  if (!(endReason === null || isEndReason(endReason))) return null;
  let blow: TubeGame["lastBlow"] = null;
  if (lastBlow !== null) {
    if (!isObj(lastBlow) || !known(lastBlow.by) || !known(lastBlow.target)) return null;
    blow = { by: lastBlow.by, target: lastBlow.target };
  }
  return {
    game: v.game,
    hostId: v.hostId,
    startAt: v.startAt,
    version: v.version,
    sinks: v.sinks,
    players,
    winnerId,
    endedAt,
    endReason,
    lastBlow: blow,
  };
};

/** broadcast 페이로드 검증 */
export const parseTubeEvent = (v: unknown): TubeEvent | null => {
  if (!isObj(v) || !str(v.playerId) || !int(v.game, 0, 1_000_000)) return null;
  const { playerId, game } = v;
  switch (v.type) {
    case "start":
    case "state": {
      if (!num(v.sentAt)) return null;
      const snapshot = parseTubeGame(v.snapshot);
      // 판 상태는 그 판의 방장만 보낸다
      if (!snapshot || snapshot.game !== game || snapshot.hostId !== playerId) return null;
      return { type: v.type, playerId, game, sentAt: v.sentAt, snapshot };
    }
    case "claim":
      return isTubeWord(v.word) ? { type: "claim", playerId, game, word: v.word } : null;
    case "late":
      return str(v.to) && isTubeWord(v.word) ? { type: "late", playerId, game, to: v.to, word: v.word } : null;
    case "sync":
      return { type: "sync", playerId, game };
    case "rematch":
      return { type: "rematch", playerId, game };
    default:
      return null;
  }
};
