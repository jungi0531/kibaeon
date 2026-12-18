"use client";

import { useEffect, useRef, useState } from "react";
import { DuelHeader } from "@/components/duel/page-header";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { SentenceView } from "@/components/sentence-view";
import { cellClass, titleClass } from "@/components/ui";
import { TypingInput, useTypingSession } from "@/components/typing";
import { useAuth } from "@/components/use-auth";
import { useDisplayClock } from "@/components/use-display-clock";
import { canSaveRecords } from "@/lib/auth/state";
import { practiceClockActive, practiceClockKey } from "@/lib/clock";
import { LIVE_WPM_PLACEHOLDER, formatLiveWpm, formatSeconds, liveStats, type PracticeResult } from "@/lib/practice";
import { saveRecord } from "@/lib/records/api";
import { practiceRecordRow } from "@/lib/records/rows";
import { getSentence, randomSentence, type Sentence } from "@/lib/sentences";

export function PracticeClient({ initialSentenceId }: { initialSentenceId: number }) {
  const [sentence, setSentence] = useState<Sentence>(() => getSentence(initialSentenceId) ?? randomSentence());
  const [round, setRound] = useState(0);
  const auth = useAuth();

  // 로그인 상태면 기록 저장(실패해도 무시)
  const onResult = (result: PracticeResult) => {
    if (!canSaveRecords(auth)) return;
    void saveRecord(practiceRecordRow({ userId: auth.userId, nickname: auth.nickname, sentenceId: sentence.id, result }));
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-3 pb-6 lg:max-w-5xl lg:gap-8 lg:px-8 lg:pt-10">
      <DuelHeader title="혼자 연습" demoNote={false} />

      <PracticeRound
        key={`${sentence.id}-${round}`}
        sentence={sentence}
        onResult={onResult}
        onRetry={() => setRound((r) => r + 1)}
        onNext={() => {
          setSentence((current) => randomSentence(current.id));
          setRound((r) => r + 1);
        }}
      />
    </main>
  );
}

function PracticeRound({
  sentence,
  onResult,
  onRetry,
  onNext,
}: {
  sentence: Sentence;
  onResult: (result: PracticeResult) => void;
  onRetry: () => void;
  onNext: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const { session, inputProps, view } = useTypingSession(sentence.text, {
    allowSubmitWithTypos: true,
    onComplete: (r) => {
      setResult(r);
      onResult(r);
    },
  });

  // 경과 시간·타수 실시간 갱신(표시용). 0.1초 표시가 바뀔 때마다 다시 그린다
  const { startedAt } = session;
  const now = useDisplayClock(practiceClockActive(startedAt, result !== null), (t) => practiceClockKey(startedAt, t));

  // 새 라운드 시작 시 입력창 포커스
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  if (result) {
    return <ResultPanel result={result} onRetry={onRetry} onNext={onNext} />;
  }

  const stats = liveStats(session, now);

  return (
    <section className="flex flex-col gap-4 lg:gap-8">
      <Stats wpm={formatLiveWpm(stats)} accuracy={stats.accuracy} elapsedMs={stats.elapsedMs} progress={stats.progress} />

      <SketchPanel as="div" className="px-4 py-4 lg:px-10 lg:py-10">
        <SentenceView text={sentence.text} chars={view.chars} extra={view.extra} />
      </SketchPanel>

      <TypingInput ref={inputRef} placeholder="위 문장을 따라 쳐 보세요" {...inputProps} />

      <p className="hidden text-sm text-muted lg:block">
        끝까지 쳤으면 틀린 글자가 있어도 Enter로 넘어갈 수 있어요. 틀린 글자는 주황색 밑줄로 표시돼요.
      </p>
    </section>
  );
}

function Stats({
  wpm,
  accuracy,
  elapsedMs,
  progress,
}: {
  wpm: string;
  accuracy: number;
  elapsedMs: number;
  progress: number;
}) {
  const percent = Math.round(progress * 100);
  return (
    <div className="flex flex-col gap-2 lg:gap-3">
      <dl className="grid grid-cols-3 gap-2 lg:gap-4">
        <Stat label="타수" value={wpm} unit={wpm === LIVE_WPM_PLACEHOLDER ? undefined : "타/분"} />
        <Stat label="정확도" value={`${accuracy}`} unit="%" danger={accuracy < 90} />
        <Stat label="시간" value={formatSeconds(elapsedMs)} />
      </dl>
      <div
        role="progressbar"
        aria-label="진행률"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-3 w-full overflow-hidden rounded-[4px] border-2 border-fg bg-surface lg:h-3.5"
      >
        <div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function Stat({ label, value, unit, danger }: { label: string; value: string; unit?: string; danger?: boolean }) {
  return (
    <div className={`flex flex-col px-3 py-2 lg:px-5 lg:py-4 ${cellClass}`}>
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className={`font-sans text-plain-lg font-semibold whitespace-nowrap tabular-nums lg:text-3xl ${danger ? "text-danger" : ""}`}>
        {value}
        {unit && <span className="ml-0.5 text-plain-xs font-normal text-muted lg:text-plain-base">{unit}</span>}
      </dd>
    </div>
  );
}

function ResultPanel({
  result,
  onRetry,
  onNext,
}: {
  result: PracticeResult;
  onRetry: () => void;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus();
  }, []);

  return (
    <section aria-live="polite" className="flex flex-col gap-6 lg:gap-10">
      <h2 className={`${titleClass} text-4xl lg:text-6xl`}>완료했어요!</h2>
      <dl className="grid grid-cols-3 gap-2 lg:gap-4">
        <ResultItem label="타수" value={`${result.wpm}`} unit="타/분" />
        <ResultItem label="정확도" value={`${result.accuracy}`} unit="%" />
        <ResultItem label="걸린 시간" value={formatSeconds(result.timeMs)} />
      </dl>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-3 lg:gap-4">
        <Keycap ref={nextRef} variant="primary" size="lg" onClick={onNext}>
          다음 문장
        </Keycap>
        <Keycap size="lg" onClick={onRetry}>
          다시하기
        </Keycap>
        <KeycapLink href="/" size="lg">
          로비로
        </KeycapLink>
      </div>
    </section>
  );
}

function ResultItem({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <SketchPanel as="div" tone="soft" className="flex flex-col px-3 py-4 lg:px-6 lg:py-8">
      <dt className="text-xs text-muted lg:text-base">{label}</dt>
      <dd className="font-sans text-xl font-bold whitespace-nowrap tabular-nums lg:text-5xl">
        {value}
        {unit && <span className="ml-1 text-plain-xs font-normal text-muted lg:text-plain-lg">{unit}</span>}
      </dd>
    </SketchPanel>
  );
}
