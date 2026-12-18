/** 필사 보관함 목록 (순수) */
import { getQuoteById } from "./date";
import type { DailyQuote } from "./quotes";
import type { DailyRecord } from "./records";

export interface ArchiveEntry {
  dateKey: string;
  quote: DailyQuote;
}

/** 출석 기록 → 최신순 문장 목록. 지금 문장 모음에 없는 id(옛 문장)는 뺀다 */
export const archiveEntries = (records: readonly DailyRecord[]): ArchiveEntry[] =>
  [...records]
    .sort((a, b) => (a.dateKst < b.dateKst ? 1 : a.dateKst > b.dateKst ? -1 : 0))
    .flatMap((r) => {
      const quote = getQuoteById(r.quoteId);
      return quote ? [{ dateKey: r.dateKst, quote }] : [];
    });
