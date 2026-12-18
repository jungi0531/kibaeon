import { archiveEntries } from "@/lib/daily/archive";
import { formatKoreanDate } from "@/lib/daily/date";
import type { DailyRecord } from "@/lib/daily/records";
import { PencilIcon } from "@/components/paper/icons";

/** 필사 보관함: 지금까지 쓴 문장을 최신순으로 다시 읽는다 */
export function ArchiveList({ records }: { records: readonly DailyRecord[] }) {
  const entries = archiveEntries(records);
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-muted">
        <PencilIcon className="h-7 w-7" />
        <p className="text-lg">아직 보관한 필사가 없어요</p>
        <p className="text-sm">오늘의 문장을 따라 쓰면 여기에 차곡차곡 모여요.</p>
      </div>
    );
  }
  return (
    <ol className="flex flex-col gap-3">
      {entries.map(({ dateKey, quote }) => (
        <li key={dateKey} className="sketch sketch-soft flex flex-col gap-2 px-4 py-3 lg:px-5 lg:py-4">
          <time dateTime={dateKey} className="font-hand text-base text-muted">
            {formatKoreanDate(dateKey)}
          </time>
          <p className="font-sans text-plain-base leading-relaxed break-keep lg:text-plain-lg">{quote.text}</p>
          <p className="font-hand text-base text-muted">
            {quote.author}
            {quote.source && <span> · {quote.source}</span>}
          </p>
        </li>
      ))}
    </ol>
  );
}
