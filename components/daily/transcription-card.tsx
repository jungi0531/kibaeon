"use client";

import { useEffect, useRef } from "react";
import { GoogleIcon, PencilIcon } from "@/components/paper/icons";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { SentenceView } from "@/components/sentence-view";
import { titleClass } from "@/components/ui";
import { signInWithGoogle } from "@/lib/auth/store";
import { formatKoreanDate } from "@/lib/daily/date";
import type { DailyQuote } from "@/lib/daily/quotes";
import type { CompletionNotice, TranscriptionProgress } from "@/lib/daily/transcription";
import { playStampSound } from "@/lib/sound";
import { playTypingSound, prepareTypingSound } from "./daily-sound";
import { StampMark } from "./stamp-mark";
import { useTranscription } from "./use-transcription";

export interface TranscriptionCardProps {
  dateKey: string;
  quote: DailyQuote;
  pencilOn: boolean;
  onTogglePencil: () => void;
  notice: CompletionNotice;
  onStart?: () => void;
  onComplete: () => void;
  onRetry: () => void;
}

/** 조용한 필사 카드: 날짜·문장·지은이, 여러 줄 입력칸, 글자 수 진행. 타수·시간·승패 없음 */
export function TranscriptionCard({ dateKey, quote, pencilOn, onTogglePencil, notice, onStart, onComplete, onRetry }: TranscriptionCardProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { done, textareaProps, view, progress } = useTranscription(quote.text, {
    onStart,
    onKey: () => playTypingSound(pencilOn),
    onPrepare: () => prepareTypingSound(pencilOn),
    onComplete: () => {
      playStampSound({ pencilOn });
      onComplete();
    },
  });

  // 처음 열 때 바로 쓸 수 있게(데스크톱). 모바일은 탭해야 키보드가 올라온다
  useEffect(() => {
    if (window.matchMedia?.("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <SketchPanel aria-labelledby="daily-card-title" className="flex flex-col gap-4 p-4 lg:gap-6 lg:p-8">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h2 id="daily-card-title" className="sr-only">
            오늘의 문장
          </h2>
          <p className="font-hand text-lg font-bold text-muted sm:text-xl lg:text-2xl">{formatKoreanDate(dateKey)}</p>
        </div>
        <PencilToggle on={pencilOn} onToggle={onTogglePencil} />
      </div>

      <figure className="flex flex-col gap-3 lg:gap-4">
        <blockquote>
          <SentenceView text={quote.text} chars={view.chars} extra={view.extra} />
        </blockquote>
        <figcaption className="font-hand text-lg text-muted lg:text-xl">
          {quote.author}
          {quote.source && <span> · {quote.source}</span>}
        </figcaption>
      </figure>

      {done ? (
        <CompletionPanel notice={notice} onRetry={onRetry} />
      ) : (
        <div className="flex flex-col gap-2">
          <textarea
            ref={inputRef}
            rows={3}
            aria-label="필사 입력"
            placeholder="위 문장을 천천히 따라 써 보세요"
            className="paper-field min-h-28 w-full resize-none px-4 py-3 font-sans text-plain-lg leading-relaxed font-normal outline-none lg:min-h-32 lg:px-6 lg:py-4 lg:text-plain-xl"
            {...textareaProps}
          />
          <ProgressLine progress={progress} />
        </div>
      )}
    </SketchPanel>
  );
}

/**
 * "연필 소리"(사각사각) 한 번 누름 토글. 전역 설정은 그대로 두고 이 카드에서만 연필 팩으로 친다.
 * 소리 없는 키캡(.silentkey)이라 루트 KeycapSound 가 전역 팩 소리를 덧내지 않는다. 켤 때 연필 소리를 한 번 들려준다.
 */
export function PencilToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const toggle = () => {
    if (!on) {
      prepareTypingSound(true);
      playTypingSound(true);
    }
    onToggle();
  };
  return (
    <button
      type="button"
      aria-pressed={on}
      data-pressed={on}
      onClick={toggle}
      className={silentKeycapClass(on ? "primary" : "default", "sm", `shrink-0 gap-1.5 whitespace-nowrap ${on ? "" : "text-muted"}`)}
    >
      <PencilIcon className="h-4 w-4" />
      연필 소리
    </button>
  );
}

/** 얇은 잉크 진행 줄 + 글자 수 */
export function ProgressLine({ progress }: { progress: TranscriptionProgress }) {
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label="필사 진행"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-valuetext={`${progress.total}자 중 ${progress.typed}자`}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-border"
      >
        <div className="h-full rounded-full bg-fg/70 transition-[width] duration-200" style={{ width: `${progress.percent}%` }} />
      </div>
      <p aria-hidden className="shrink-0 font-mono text-plain-sm text-muted tabular-nums">
        {progress.typed} / {progress.total}자
      </p>
    </div>
  );
}

const NOTICE_TEXT: Record<CompletionNotice, string> = {
  saved: "출석 도장을 찍었어요. 아래 도장판에서 확인해 보세요.",
  preview: "미리보기에서는 도장판에만 잠깐 보이고 저장되지 않아요.",
  guest: "로그인하면 출석 도장과 필사 기록이 저장돼요",
  demo: "데모 모드에서는 기록이 저장되지 않아요. 필사는 언제든 할 수 있어요.",
  pending: "",
};

/** 필사를 마친 뒤: 안내 + 다시 써보기. 게스트에게는 구글 로그인(선택)을 살짝 권한다 */
export function CompletionPanel({ notice, onRetry }: { notice: CompletionNotice; onRetry: () => void }) {
  const retryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    retryRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div aria-live="polite" className="flex flex-col gap-4 pt-2">
      <div className="flex items-center gap-3 lg:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className={`${titleClass} text-3xl lg:text-4xl`}>오늘의 필사를 마쳤어요</p>
          {NOTICE_TEXT[notice] && <p className="text-base text-muted lg:text-lg">{NOTICE_TEXT[notice]}</p>}
        </div>
        <StampMark size={160} press priority alt="출석 도장" className="h-24 w-24 shrink-0 lg:h-36 lg:w-36" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3">
        {notice === "guest" && (
          <Keycap variant="primary" onClick={() => void signInWithGoogle("/daily")}>
            <GoogleIcon className="h-4 w-4" />
            구글로 로그인
          </Keycap>
        )}
        <Keycap ref={retryRef} variant={notice === "guest" ? "default" : "primary"} onClick={onRetry}>
          <PencilIcon className="h-4 w-4" />
          다시 써보기
        </Keycap>
        <KeycapLink href="/">로비로</KeycapLink>
      </div>
    </div>
  );
}
