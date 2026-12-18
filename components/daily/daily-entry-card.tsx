"use client";

import Link from "next/link";
import { PencilIcon } from "@/components/paper/icons";
import { keycapClass } from "@/components/paper/keycap-class";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { useAuth } from "@/components/use-auth";
import { getDailyQuote } from "@/lib/daily/date";
import { StampMark } from "./stamp-mark";
import { useDailyRecords } from "./use-daily-records";
import { useKstToday } from "./use-kst-today";

/** 로비의 "오늘의 필사" 입구. 오늘 문장 한 토막과, 로그인해 오늘 마쳤으면 작은 도장 */
export function DailyEntryCard() {
  const today = useKstToday();
  const auth = useAuth();
  const { records } = useDailyRecords(auth);
  const done = today !== null && (records?.some((r) => r.dateKst === today) ?? false);
  return <DailyEntryCardView dateKey={today} done={done} />;
}

/** 그리기만(테스트·서버 렌더용). dateKey 가 null 이면 아직 날짜를 모르는 상태 */
export function DailyEntryCardView({ dateKey, done }: { dateKey: string | null; done: boolean }) {
  const quote = dateKey ? getDailyQuote(dateKey) : null;
  return (
    <SketchPanel aria-labelledby="daily-entry-title" className="relative flex flex-col gap-3 p-4 lg:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="daily-entry-title" className="flex items-center gap-2 font-hand text-xl font-bold">
          <PencilIcon className="h-5 w-5" />
          오늘의 필사
        </h2>
        {done && (
          <p className="flex items-center gap-1 text-sm font-semibold text-danger">
            <StampMark size={40} alt="" className="h-10 w-10 -rotate-6" />
            오늘 완료
          </p>
        )}
      </div>
      <p className="line-clamp-2 min-h-12 font-sans text-plain-sm leading-relaxed text-fg break-keep lg:text-plain-base">
        {quote ? quote.text : "하루 한 문장을 천천히 따라 써 봐요."}
      </p>
      {quote && <p className="-mt-1 font-hand text-base text-muted">{quote.author}</p>}
      <Link href="/daily" className={keycapClass(done ? "default" : "primary", "sm", "w-full")} data-testid="lobby-daily">
        {done ? "오늘 문장 다시 읽기" : "한 줄 쓰러 가기"}
      </Link>
    </SketchPanel>
  );
}
