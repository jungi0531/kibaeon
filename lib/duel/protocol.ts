/**
 * 대결 실시간 프로토콜 (docs/plan.md 4장).
 * 채널 `room:{code}` 의 presence 페이로드와 broadcast 이벤트(이벤트 이름은 모두 "duel", 종류는 payload.type).
 */
import { isCharacterId, type CharacterId } from "@/lib/characters";
import { getSentence } from "@/lib/sentences";
import { SLIP_KINDS, SLIP_TEXT_MAX, stripUnsafeChars, type SharedSlip, type SlipKind } from "./slips";

export interface PresenceMeta {
  playerId: string;
  nickname: string;
  /** 이 라운드에 준비했는지 */
  ready: boolean;
  /** 입장 시각(epoch ms). 호스트·정원 순서 결정용. 같은 페이지에서 재연결해도 유지된다 */
  joinedAt: number;
  /** 이 사람이 있는 라운드(이벤트 번호). 판마다·재대결마다 오른다 */
  round: number;
  /** 고른 키캡 캐릭터(선택). 예전 클라이언트는 보내지 않는다 */
  character?: CharacterId;
}

export type DuelEvent =
  | { type: "ready"; playerId: string; round: number; ready: boolean }
  | { type: "start"; playerId: string; round: number; sentenceId: number; startAt: number }
  | { type: "progress"; playerId: string; round: number; typedJamo: number; correctJamo: number; progress: number }
  | { type: "finish"; playerId: string; round: number; wpm: number; accuracy: number; timeMs: number }
  | { type: "rematch"; playerId: string; round: number }
  | SlipEvent;

/**
 * 오타 명장면: 판이 끝날 때마다 이번 시리즈에서 고른 내 오타 하나(없으면 kind "none").
 * round = 방금 끝난 판의 번호. 화면에만 보이고 DB·콘솔·오류 보고로는 보내지 않는다.
 */
export type SlipEvent = { type: "slip"; playerId: string; round: number } & SharedSlip;

export const BROADCAST_EVENT = "duel";
export const channelName = (code: string) => `room:${code}`;

export const ROOM_CAPACITY = 2;
/** 시작 신호 후 카운트다운 길이 */
export const COUNTDOWN_MS = 3000;
/** 한 사람이 끝난 뒤 상대를 기다리는 시간 */
export const FINISH_GRACE_MS = 10_000;
/** 경기 중 상대 연결이 끊겼을 때 재접속을 기다리는 시간 */
export const RECONNECT_GRACE_MS = 10_000;
/** progress 이벤트 최소 간격(최대 10회/초) */
export const PROGRESS_INTERVAL_MS = 100;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const int = (v: unknown, min: number, max: number): v is number =>
  num(v) && Number.isInteger(v) && v >= min && v <= max;

/** 오타 글자: 문자열만, 제어·서식 문자는 빼고, 비어 있거나 SLIP_TEXT_MAX 자를 넘으면 거절(자르지 않음) */
const slipText = (v: unknown): string | null => {
  if (typeof v !== "string" || v.length > SLIP_TEXT_MAX * 4) return null;
  const text = stripUnsafeChars(v).trim();
  const length = Array.from(text).length;
  return length > 0 && length <= SLIP_TEXT_MAX ? text : null;
};

const isSlipKind = (v: unknown): v is SlipKind => typeof v === "string" && (SLIP_KINDS as readonly string[]).includes(v);

const parseSharedSlip = (v: Obj): SharedSlip | null => {
  if (v.kind === "none") return { kind: "none" };
  if (!isSlipKind(v.kind)) return null;
  const typed = slipText(v.typed);
  const expected = slipText(v.expected);
  if (typed === null || expected === null) return null;
  if (v.kind !== "hanyeong") return { kind: v.kind, typed, expected };
  const converted = slipText(v.converted);
  return converted === null ? null : { kind: v.kind, typed, expected, converted };
};

/** presence 페이로드 검증. 이상한 값은 null */
export const parsePresenceMeta = (v: unknown): PresenceMeta | null => {
  if (!isObj(v)) return null;
  const { playerId, nickname, ready, joinedAt, round, character } = v;
  if (!str(playerId) || typeof nickname !== "string" || typeof ready !== "boolean") return null;
  if (!num(joinedAt) || !int(round, 0, 1_000_000)) return null;
  // 제어·서식 문자(글자 방향 뒤집기·영폭 문자 등)는 화면을 어지럽히므로 뺀다
  const name = stripUnsafeChars(nickname).trim().slice(0, 12).trim();
  if (!name) return null;
  const meta: PresenceMeta = { playerId, nickname: name, ready, joinedAt, round };
  // 캐릭터는 꾸밈 정보라 이상한 값이면 그 필드만 버린다
  return isCharacterId(character) ? { ...meta, character } : meta;
};

/** broadcast 페이로드 검증. 신뢰할 수 없는 입력이므로 모든 필드를 확인한다 */
export const parseDuelEvent = (v: unknown): DuelEvent | null => {
  if (!isObj(v) || !str(v.playerId) || !int(v.round, 0, 1_000_000)) return null;
  const { playerId, round } = v;
  switch (v.type) {
    case "ready":
      return typeof v.ready === "boolean" ? { type: "ready", playerId, round, ready: v.ready } : null;
    case "start":
      // 모르는 문장 번호면 받는 쪽이 문장을 그릴 수 없으므로 거절
      return int(v.sentenceId, 1, 100_000) && getSentence(v.sentenceId) !== undefined && num(v.startAt)
        ? { type: "start", playerId, round, sentenceId: v.sentenceId, startAt: v.startAt }
        : null;
    case "progress":
      return int(v.typedJamo, 0, 100_000) && int(v.correctJamo, 0, 100_000) && num(v.progress) && v.progress >= 0 && v.progress <= 1
        ? { type: "progress", playerId, round, typedJamo: v.typedJamo, correctJamo: v.correctJamo, progress: v.progress }
        : null;
    case "finish":
      return int(v.wpm, 0, 100_000) && int(v.accuracy, 0, 100) && int(v.timeMs, 0, 3_600_000)
        ? { type: "finish", playerId, round, wpm: v.wpm, accuracy: v.accuracy, timeMs: v.timeMs }
        : null;
    case "rematch":
      return { type: "rematch", playerId, round };
    case "slip": {
      const slip = parseSharedSlip(v);
      return slip ? { type: "slip", playerId, round, ...slip } : null;
    }
    default:
      return null;
  }
};

/**
 * 입장 시각 정하기. 기기마다 시계가 다르므로, 이미 있는 사람들의 joinedAt 보다 항상 뒤가 되게 한다.
 * (시계가 느린 기기가 나중에 들어와 먼저 온 참가자를 "가득 참"으로 밀어내는 것을 막는다)
 */
export const arrivalStamp = (now: number, others: readonly { joinedAt: number }[]): number =>
  Math.max(now, ...others.map((o) => o.joinedAt + 1));
