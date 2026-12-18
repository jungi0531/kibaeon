"use client";

import { useState } from "react";
import { DuelHeader } from "@/components/duel/page-header";
import { Keycap } from "@/components/paper/keycap";
import { RecordsTabs } from "@/components/daily/records-tabs";
import { SaveFailedNotice } from "@/components/daily/save-failed-notice";
import { TranscriptionCard } from "@/components/daily/transcription-card";
import { useDailyRecords } from "@/components/daily/use-daily-records";
import { useKstToday } from "@/components/daily/use-kst-today";
import { useAuth } from "@/components/use-auth";
import { getDailyQuote } from "@/lib/daily/date";
import { saveDailyRecord } from "@/lib/daily/records";
import { completionNotice, shouldSaveAttendance } from "@/lib/daily/transcription";

/** 오늘의 필사: 위에는 필사 카드, 아래(데스크톱은 오른쪽)에는 출석 도장판·필사 보관함 */
export function DailyClient() {
  const today = useKstToday();
  const auth = useAuth();
  const { records, addRecord } = useDailyRecords(auth);
  const [pencilOn, setPencilOn] = useState(false);
  const [round, setRound] = useState(0);
  // 쓰기 시작한 날을 붙잡아 둔다: 쓰는 도중 자정이 지나도 문장이 바뀌지 않는다(DB 는 어제 날짜까지 받는다)
  const [lockedDate, setLockedDate] = useState<string | null>(null);
  const activeDate = lockedDate ?? today;
  // 저장에 실패한 출석(다시 저장할 내용). 화면의 낙관적 도장은 그대로 두고 실패만 알린다
  const [failedSave, setFailedSave] = useState<{ userId: string; dateKey: string; quoteId: string } | null>(null);
  const [retrying, setRetrying] = useState(false);

  const save = async (attempt: { userId: string; dateKey: string; quoteId: string }) => {
    const result = await saveDailyRecord(attempt.userId, attempt.dateKey, attempt.quoteId);
    setFailedSave(result.ok ? null : attempt);
  };

  const retrySave = () => {
    if (!failedSave || retrying) return;
    setRetrying(true);
    void save(failedSave).finally(() => setRetrying(false));
  };

  const complete = (dateKey: string) => {
    const quote = getDailyQuote(dateKey);
    const alreadyStamped = records?.some((r) => r.dateKst === dateKey) ?? false;
    if (auth.status === "signedIn") addRecord({ dateKst: dateKey, quoteId: quote.id, completedAt: new Date().toISOString() });
    // 저장 실패는 필사 흐름을 막지 않고, 카드 곁에 짧게 알린다
    if (shouldSaveAttendance(auth, alreadyStamped) && auth.status === "signedIn") void save({ userId: auth.userId, dateKey, quoteId: quote.id });
  };

  const startToday = () => {
    setLockedDate(null);
    setRound((r) => r + 1);
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-3 pb-10 lg:max-w-6xl lg:gap-8 lg:px-8 lg:pt-10">
      <DuelHeader title="오늘의 필사" demoNote={false} />

      {activeDate === null || today === null ? (
        <DailySkeleton />
      ) : (
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
          <div className="flex flex-col gap-3">
            {today !== activeDate && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-dashed border-border px-3 py-2">
                <p className="text-sm text-muted">날짜가 바뀌었어요. 새 문장이 기다리고 있어요.</p>
                <Keycap size="sm" onClick={startToday}>
                  오늘 문장 쓰기
                </Keycap>
              </div>
            )}
            {failedSave && auth.status === "signedIn" && failedSave.userId === auth.userId && (
              <SaveFailedNotice onRetry={retrySave} retrying={retrying} />
            )}
            <TranscriptionCard
              key={`${activeDate}-${round}`}
              dateKey={activeDate}
              quote={getDailyQuote(activeDate)}
              pencilOn={pencilOn}
              onTogglePencil={() => setPencilOn((on) => !on)}
              notice={completionNotice(auth)}
              onStart={() => setLockedDate(activeDate)}
              onComplete={() => complete(activeDate)}
              onRetry={() => {
                setLockedDate(null);
                setRound((r) => r + 1);
              }}
            />
          </div>
          <RecordsTabs auth={auth} records={records} todayKst={today} />
        </div>
      )}
    </main>
  );
}

/** 한국 날짜를 브라우저에서 확인하기 전(서버 렌더·하이드레이션) */
function DailySkeleton() {
  return (
    <div aria-busy="true" className="sketch sketch-dashed flex min-h-64 items-center justify-center p-6 text-muted">
      오늘의 문장을 펼치는 중이에요…
    </div>
  );
}
