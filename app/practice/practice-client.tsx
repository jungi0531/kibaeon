"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SentenceView } from "@/components/sentence-view";
import { SoundToggle } from "@/components/sound-toggle";
import { TypingInput, useTypingSession } from "@/components/typing";
import { useAuth } from "@/components/use-auth";
import { useDisplayClock } from "@/components/use-display-clock";
import { canSaveRecords } from "@/lib/auth/state";
import { practiceClockActive, practiceClockKey } from "@/lib/clock";
import { formatSeconds, liveStats, type PracticeResult } from "@/lib/practice";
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
    <main className="mx-auto flex flex-1 w-full max-w-md flex-col gap-4 px-4 pt-3 pb-6 lg:max-w-5xl lg:gap-8 lg:px-8 lg:pt-16">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="rounded-md text-sm text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            ← 처음으로
          </Link>
          <h1 className="text-base font-semibold lg:text-xl">혼자 연습</h1>
        </div>
        <SoundToggle />
      </header>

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
      <Stats wpm={stats.wpm} accuracy={stats.accuracy} elapsedMs={stats.elapsedMs} progress={stats.progress} />

      <div className="rounded-xl border border-border bg-surface px-4 py-4 lg:px-10 lg:py-10">
        <SentenceView text={sentence.text} chars={view.chars} extra={view.extra} />
      </div>

      <TypingInput ref={inputRef} placeholder="위 문장을 따라 쳐 보세요" {...inputProps} />

      <p className="hidden text-sm text-muted lg:block">
        끝까지 쳤으면 틀린 글자가 있어도 Enter로 넘어갈 수 있어요. 틀린 글자는 빨간색으로 표시돼요.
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
  wpm: number;
  accuracy: number;
  elapsedMs: number;
  progress: number;
}) {
  const percent = Math.round(progress * 100);
  return (
    <div className="flex flex-col gap-2 lg:gap-3">
      <dl className="grid grid-cols-3 gap-2 lg:gap-4">
        <Stat label="타수" value={`${wpm}`} unit="타/분" />
        <Stat label="정확도" value={`${accuracy}`} unit="%" danger={accuracy < 90} />
        <Stat label="시간" value={formatSeconds(elapsedMs)} />
      </dl>
      <div
        role="progressbar"
        aria-label="진행률"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 w-full overflow-hidden rounded-full bg-border lg:h-2"
      >
        <div className="h-full rounded-full bg-fg transition-[width] duration-150" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function Stat({ label, value, unit, danger }: { label: string; value: string; unit?: string; danger?: boolean }) {
  return (
    <div className="flex flex-col rounded-lg border border-border px-3 py-2 lg:px-5 lg:py-4">
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className={`text-lg font-semibold whitespace-nowrap tabular-nums lg:text-3xl ${danger ? "text-danger" : ""}`}>
        {value}
        {unit && <span className="ml-0.5 text-xs font-normal text-muted lg:text-base">{unit}</span>}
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

  const button =
    "rounded-xl border px-4 py-3 text-center font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg lg:py-4";

  return (
    <section aria-live="polite" className="flex flex-col gap-6 lg:gap-10">
      <h2 className="text-2xl font-bold lg:text-4xl">완료했어요!</h2>
      <dl className="grid grid-cols-3 gap-2 lg:gap-4">
        <ResultItem label="타수" value={`${result.wpm}`} unit="타/분" />
        <ResultItem label="정확도" value={`${result.accuracy}`} unit="%" />
        <ResultItem label="걸린 시간" value={formatSeconds(result.timeMs)} />
      </dl>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-3 lg:gap-4">
        <button ref={nextRef} type="button" onClick={onNext} className={`${button} border-fg bg-fg text-bg`}>
          다음 문장
        </button>
        <button type="button" onClick={onRetry} className={`${button} border-border hover:border-fg`}>
          다시하기
        </button>
        <Link href="/" className={`${button} border-border hover:border-fg`}>
          홈으로
        </Link>
      </div>
    </section>
  );
}

function ResultItem({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex flex-col rounded-xl border border-border bg-surface px-3 py-4 lg:px-6 lg:py-8">
      <dt className="text-xs text-muted lg:text-base">{label}</dt>
      <dd className="text-xl font-bold whitespace-nowrap tabular-nums lg:text-5xl">
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-muted lg:text-lg">{unit}</span>}
      </dd>
    </div>
  );
}
