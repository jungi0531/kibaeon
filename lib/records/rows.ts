/**
 * 로그인 사용자 기록(match_results) 저장 행 만들기·검증.
 * DB check 제약과 같은 규칙을 앞에서 한 번 더 지켜, 잘못된 값은 보내지 않는다.
 */
import { canSaveRecords, type AuthState } from "@/lib/auth/state";
import { NICKNAME_MAX } from "@/lib/duel/identity";
import type { MatchResultRow } from "@/lib/duel/records";
import { lastRound, matchResultRow } from "@/lib/duel/view";
import type { DuelState } from "@/lib/duel/machine";
import type { RoundRecord } from "@/lib/duel/series";
import { isValidRoomCode } from "@/lib/duel/room-code";
import type { PracticeResult } from "@/lib/practice";
import { isPlausibleResult } from "./plausible";

export type RecordMode = "practice" | "duel";
export type RecordOutcome = "win" | "lose" | "draw";

export interface RecordInsert {
  user_id: string;
  mode: RecordMode;
  nickname: string;
  room_code: string | null;
  sentence_id: number | null;
  wpm: number | null;
  accuracy: number | null;
  time_ms: number | null;
  finished: boolean;
  outcome: RecordOutcome | null;
  by_forfeit: boolean;
  won: boolean | null;
}

export const LIMITS = { wpm: 1200, accuracy: 100, timeMs: 3_600_000 } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const intIn = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const statsShapeOk = (r: Record<string, unknown>): boolean =>
  r.finished === true
    ? intIn(r.wpm, LIMITS.wpm) && intIn(r.accuracy, LIMITS.accuracy) && intIn(r.time_ms, LIMITS.timeMs)
    : r.finished === false && r.wpm === null && r.accuracy === null && r.time_ms === null;

const modeShapeOk = (r: Record<string, unknown>): boolean => {
  if (r.mode === "practice") {
    return r.room_code === null && r.outcome === null && r.won === null && r.by_forfeit === false && r.finished === true;
  }
  if (r.mode !== "duel") return false;
  if (typeof r.room_code !== "string" || !isValidRoomCode(r.room_code)) return false;
  if (r.outcome !== "win" && r.outcome !== "lose" && r.outcome !== "draw") return false;
  return r.won === (r.outcome === "win") && typeof r.by_forfeit === "boolean" && (!r.by_forfeit || r.outcome === "win");
};

export const validateRecordInsert = (row: unknown): RecordInsert | null => {
  if (!isObj(row)) return null;
  if (typeof row.user_id !== "string" || !UUID.test(row.user_id)) return null;
  if (typeof row.nickname !== "string" || row.nickname.length < 1 || Array.from(row.nickname).length > NICKNAME_MAX) return null;
  if (row.sentence_id !== null && !(intIn(row.sentence_id, 100_000) && row.sentence_id > 0)) return null;
  if (!statsShapeOk(row) || !modeShapeOk(row)) return null;
  if (!isPlausibleResult(typeof row.wpm === "number" ? row.wpm : null, typeof row.time_ms === "number" ? row.time_ms : null)) return null;
  return pickColumns(row);
};

const COLUMNS = [
  "user_id",
  "mode",
  "nickname",
  "room_code",
  "sentence_id",
  "wpm",
  "accuracy",
  "time_ms",
  "finished",
  "outcome",
  "by_forfeit",
  "won",
] as const satisfies readonly (keyof RecordInsert)[];

/** 검증을 마친 객체에서 알려진 컬럼만 골라 낸다 */
const pickColumns = (row: Record<string, unknown>): RecordInsert =>
  Object.fromEntries(COLUMNS.map((key) => [key, row[key]])) as unknown as RecordInsert;

export const practiceRecordRow = (args: {
  userId: string;
  nickname: string;
  sentenceId: number;
  result: PracticeResult;
}): RecordInsert | null =>
  validateRecordInsert({
    user_id: args.userId,
    mode: "practice",
    nickname: args.nickname,
    room_code: null,
    sentence_id: args.sentenceId,
    wpm: args.result.wpm,
    accuracy: args.result.accuracy,
    time_ms: args.result.timeMs,
    finished: true,
    outcome: null,
    by_forfeit: false,
    won: null,
  } satisfies RecordInsert);

const myOutcome = (round: RoundRecord, meId: string): { outcome: RecordOutcome; byForfeit: boolean } => {
  if (round.winnerId === null) return { outcome: "draw", byForfeit: false };
  return round.winnerId === meId ? { outcome: "win", byForfeit: round.byForfeit } : { outcome: "lose", byForfeit: false };
};

/**
 * 판이 끝났을 때 내 대결 기록(시리즈의 판마다 한 행, 예전과 같은 모양). 못 끝내고 진 판도 패배로 남긴다.
 * 시리즈 승패는 아직 저장하지 않는다(docs/plan.md).
 */
export const duelRecordRow = (args: {
  state: DuelState;
  roomCode: string;
  nickname: string;
  userId: string;
}): RecordInsert | null => {
  const { state } = args;
  const round = lastRound(state);
  if (!round || !state.roster.some((r) => r.playerId === state.meId)) return null;
  const mine = myOutcome(round, state.meId);
  const stats = round.results[state.meId];
  return validateRecordInsert({
    user_id: args.userId,
    mode: "duel",
    nickname: args.nickname,
    room_code: args.roomCode,
    sentence_id: round.sentenceId,
    wpm: stats?.wpm ?? null,
    accuracy: stats?.accuracy ?? null,
    time_ms: stats?.timeMs ?? null,
    finished: !!stats,
    outcome: mine.outcome,
    by_forfeit: mine.byForfeit,
    won: mine.outcome === "win",
  } satisfies RecordInsert);
};

export type DuelSave = { kind: "member"; row: RecordInsert } | { kind: "guest"; row: MatchResultRow };

/**
 * 경기가 끝났을 때 저장할 행.
 * 로그인 → 회원 기록(못 끝낸 패배 포함), 비로그인·데모 → 예전 게스트 기록(완주했을 때만), 미리보기 → 저장 안 함.
 */
export const duelRowToSave = (args: {
  state: DuelState;
  roomCode: string;
  nickname: string;
  auth: AuthState;
}): DuelSave | null => {
  const { auth } = args;
  if (auth.status === "signedIn") {
    if (!canSaveRecords(auth)) return null;
    const row = duelRecordRow({ state: args.state, roomCode: args.roomCode, nickname: args.nickname, userId: auth.userId });
    return row && { kind: "member", row };
  }
  const row = matchResultRow(args.state, args.roomCode, args.nickname);
  return row && { kind: "guest", row };
};
