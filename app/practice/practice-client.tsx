"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SentenceView } from "@/components/sentence-view";
import { SoundToggle } from "@/components/sound-toggle";
import {
  applyInput,
  canFinish,
  createSession,
  evaluateChars,
  finishSession,
  formatSeconds,
  liveStats,
  type PracticeResult,
} from "@/lib/practice";
import { getSentence, randomSentence, type Sentence } from "@/lib/sentences";
import { playKeySound, prepareSound } from "@/lib/sound";

export function PracticeClient({ initialSentenceId }: { initialSentenceId: number }) {
  const [sentence, setSentence] = useState<Sentence>(() => getSentence(initialSentenceId) ?? randomSentence());
  const [round, setRound] = useState(0);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pt-3 pb-6 lg:max-w-5xl lg:gap-8 lg:px-8 lg:pt-16">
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
  onRetry,
  onNext,
}: {
  sentence: Sentence;
  onRetry: () => void;
  onNext: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const [session, setSession] = useState(() => createSession(sentence.text));
  const [composing, setComposing] = useState(false);
  const [now, setNow] = useState(0);
  const [result, setResult] = useState<PracticeResult | null>(null);

  // 경과 시간·타수 실시간 갱신
  useEffect(() => {
    if (session.startedAt === null || result) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [session.startedAt, result]);

  // 새 라운드 시작 시 입력창 포커스
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleValue = (value: string, isComposing: boolean) => {
    if (result) return;
    const at = Date.now();
    const { session: next, added } = applyInput(session, value, at);
    if (added > 0) playKeySound();
    setSession(next);
    setNow(at);
    if (canFinish(sentence.text, value, isComposing)) setResult(finishSession(next, at));
  };

  if (result) {
    return <ResultPanel result={result} onRetry={onRetry} onNext={onNext} />;
  }

  const stats = liveStats(session, now);
  const { chars, extra } = evaluateChars(sentence.text, session.value, composing);

  return (
    <section className="flex flex-col gap-4 lg:gap-8">
      <Stats wpm={stats.wpm} accuracy={stats.accuracy} elapsedMs={stats.elapsedMs} progress={stats.progress} />

      <div className="rounded-xl border border-border bg-surface px-4 py-4 lg:px-10 lg:py-10">
        <SentenceView text={sentence.text} chars={chars} extra={extra} />
      </div>

      <input
        ref={inputRef}
        type="text"
        value={session.value}
        aria-label="문장 입력"
        placeholder="위 문장을 따라 쳐 보세요"
        lang="ko"
        inputMode="text"
        enterKeyHint="done"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        onFocus={prepareSound}
        onPointerDown={prepareSound}
        onPaste={(e) => e.preventDefault()}
        onDrop={(e) => e.preventDefault()}
        onCompositionStart={() => {
          composingRef.current = true;
          setComposing(true);
        }}
        onCompositionEnd={(e) => {
          composingRef.current = false;
          setComposing(false);
          // 마지막 글자 확정 직후 완료 판정 (예: Enter 로 조합 확정)
          handleValue(e.currentTarget.value, false);
        }}
        onChange={(e) => {
          const native = e.nativeEvent as InputEvent;
          handleValue(e.target.value, composingRef.current || native.isComposing === true);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          // 조합 중 Enter 는 IME 가 글자를 확정하도록 그대로 둔다(compositionend 에서 완료 판정).
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          if (canFinish(sentence.text, e.currentTarget.value, composingRef.current)) {
            handleValue(e.currentTarget.value, false);
          }
        }}
        className="w-full rounded-xl border border-border bg-bg px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-fg lg:px-6 lg:py-4 lg:text-2xl"
      />

      <p className="hidden text-sm text-muted lg:block">
        틀린 글자는 지우고 다시 쳐야 완료돼요. 마지막 글자는 Enter로 확정할 수 있어요.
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
