/**
 * 시리즈(5판 3선승) 설정과 순수 계산. 판 수·선승 수는 모두 여기서 나온다(다른 곳에 2·3을 적지 않는다).
 *
 * - 한 판 = 문장 하나(SENTENCES_PER_ROUND). 1보다 크게 하는 것은 아직 지원하지 않는다:
 *   start 이벤트가 sentenceId 하나만 싣기 때문(늘리려면 프로토콜에 문장 목록을 실어야 한다).
 * - 비긴 판은 점수 없이 새 문장으로 다시 한다(판 기록에는 무승부로 남는다).
 * - 판 승자는 각자 같은 finish 기록(timeMs)으로 판정하므로 두 화면이 같은 점수를 본다.
 */
import { SENTENCES, type Sentence } from "@/lib/sentences";
import type { FinishInfo } from "./machine";

export const ROUNDS_TO_WIN = 3;
export const SENTENCES_PER_ROUND = 1;
export const BEST_OF = 2 * ROUNDS_TO_WIN - 1;

/** 판이 끝나고 다음 판 카운트다운까지 결과를 보여 주는 시간 */
export const BETWEEN_ROUNDS_MS = 2500;
/** 재대결을 누르고 상대를 기다리는 최대 시간 */
export const REMATCH_TIMEOUT_MS = 15_000;

/** 끝난 한 판 */
export interface RoundRecord {
  /** 이 판의 이벤트 라운드 번호(DuelState.round) */
  round: number;
  sentenceId: number;
  /** 무승부면 null */
  winnerId: string | null;
  byForfeit: boolean;
  /** 판이 끝난 순간의 완주 기록 */
  results: Record<string, FinishInfo>;
}

export type RoundMark = "win" | "lose" | "draw";

export const seriesLabel = (): string => `${BEST_OF}판 ${ROUNDS_TO_WIN}선승`;

export const roundWins = (rounds: readonly RoundRecord[], playerId: string): number =>
  rounds.filter((r) => r.winnerId === playerId).length;

/** 판마다 그 사람 입장의 표시(승·패·무) */
export const roundMarks = (rounds: readonly RoundRecord[], playerId: string): RoundMark[] =>
  rounds.map((r) => (r.winnerId === null ? "draw" : r.winnerId === playerId ? "win" : "lose"));

/** 시리즈 승자: 부전승 판이 있으면 그 판의 승자, 아니면 먼저 ROUNDS_TO_WIN 판을 이긴 사람 */
export const seriesWinnerId = (rounds: readonly RoundRecord[]): string | null => {
  const wins = new Map<string, number>();
  for (const r of rounds) {
    if (r.winnerId === null) continue;
    if (r.byForfeit) return r.winnerId;
    const n = (wins.get(r.winnerId) ?? 0) + 1;
    if (n >= ROUNDS_TO_WIN) return r.winnerId;
    wins.set(r.winnerId, n);
  }
  return null;
};

/** 다음 판 문장: 이미 쓴 문장은 빼고. 다 썼으면 마지막에 쓴 문장만 뺀다 */
export const pickSentence = (usedIds: readonly number[], rng: () => number = Math.random): Sentence => {
  const used = new Set(usedIds);
  const fresh = SENTENCES.filter((s) => !used.has(s.id));
  const last = usedIds[usedIds.length - 1];
  const pool = fresh.length > 0 ? fresh : SENTENCES.filter((s) => s.id !== last);
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[index];
};
