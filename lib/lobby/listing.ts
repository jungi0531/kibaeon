/**
 * 로비 방 목록. Supabase Realtime presence 채널 "lobby" 에 방을 만든 사람이 자기 방을 알린다(DB 변경 없음).
 * 여기는 검증·정리·정렬·상태 → 항목 변환만 하는 순수 함수.
 */
import { isCharacterId, type CharacterId } from "@/lib/characters";
import { roomStatus, type DuelState } from "@/lib/duel/machine";
import { ROOM_CAPACITY } from "@/lib/duel/protocol";
import { stripUnsafeChars } from "@/lib/duel/slips";
import { NICKNAME_MAX } from "@/lib/duel/identity";
import { isValidRoomCode } from "@/lib/duel/room-code";

export const LOBBY_CHANNEL = "lobby";
/** 이보다 오래 갱신되지 않은 항목은 버린다 */
export const LOBBY_STALE_MS = 120_000;
/** 방장이 항목을 다시 알리는 간격(updatedAt 갱신) */
export const LOBBY_REFRESH_MS = 30_000;

export type LobbyPhase = "waiting" | "playing";

export interface LobbyEntry {
  code: string;
  hostNickname: string;
  character: CharacterId;
  players: 1 | 2;
  phase: LobbyPhase;
  updatedAt: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const cleanNickname = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const name = stripUnsafeChars(v).trim();
  const length = Array.from(name).length;
  return length >= 1 && length <= NICKNAME_MAX ? name : null;
};

const parsePlayers = (v: unknown): 1 | 2 | null => (v === 1 || v === 2 ? v : null);
const parsePhase = (v: unknown): LobbyPhase | null => (v === "waiting" || v === "playing" ? v : null);

export const parseLobbyEntry = (v: unknown): LobbyEntry | null => {
  if (!isObj(v)) return null;
  const { code, character, updatedAt } = v;
  const hostNickname = cleanNickname(v.hostNickname);
  const players = parsePlayers(v.players);
  const phase = parsePhase(v.phase);
  if (typeof code !== "string" || !isValidRoomCode(code)) return null;
  if (hostNickname === null || players === null || phase === null || !isCharacterId(character)) return null;
  if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) return null;
  return { code, hostNickname, character, players, phase, updatedAt };
};

const byListOrder = (a: LobbyEntry, b: LobbyEntry): number =>
  Number(a.phase !== "waiting") - Number(b.phase !== "waiting") || b.updatedAt - a.updatedAt || (a.code < b.code ? -1 : 1);

/** presenceState() → 검증, 방 코드별 최신 하나, 오래된 것 제외, 대기중 먼저·최신순 */
export const lobbyEntriesFromPresence = (state: Record<string, unknown[]>, now: number): LobbyEntry[] => {
  const byCode = new Map<string, LobbyEntry>();
  for (const raw of Object.values(state).flat()) {
    const entry = parseLobbyEntry(raw);
    if (!entry || now - entry.updatedAt >= LOBBY_STALE_MS) continue;
    const prev = byCode.get(entry.code);
    if (!prev || entry.updatedAt > prev.updatedAt) byCode.set(entry.code, entry);
  }
  return [...byCode.values()].sort(byListOrder);
};

export const canJoin = (entry: LobbyEntry): boolean => entry.phase === "waiting" && entry.players < ROOM_CAPACITY;

export interface LobbyPresence {
  /** 이 방의 참가자로 들어가 있는지(입장 전·정원 초과면 false) */
  joined: boolean;
  players: 1 | 2;
  phase: LobbyPhase;
}

/** 대결 상태 → 로비에 보일 인원·상태. 카운트다운·경기·결과는 모두 게임중 */
export const lobbyPresenceOf = (state: DuelState): LobbyPresence => ({
  joined: roomStatus(state) === "joined",
  players: state.members.length >= ROOM_CAPACITY ? 2 : 1,
  phase: state.phase === "lobby" ? "waiting" : "playing",
});

export interface AdvertiseInput extends LobbyPresence {
  code: string;
  hostNickname: string;
  character: CharacterId;
  now: number;
}

/** 로비에 알릴 항목. 방에 제대로 들어가 있지 않거나 값이 이상하면 null */
export const advertisedEntry = ({ code, hostNickname, character, joined, players, phase, now }: AdvertiseInput): LobbyEntry | null => {
  if (!joined || !isValidRoomCode(code)) return null;
  const name = Array.from(hostNickname.trim()).slice(0, NICKNAME_MAX).join("").trim();
  if (!name) return null;
  return { code, hostNickname: name, character, players, phase, updatedAt: now };
};
