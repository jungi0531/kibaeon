"use client";

/**
 * 연습·대결 공통 타자 입력: IME 조합 처리, 자모 채점, 키 소리.
 * CLAUDE.md 의 "한글 IME 조합 처리 원칙"을 여기 한 곳에서 지킨다.
 */
import { useRef, useState, type ComponentProps, type Ref } from "react";
import {
  applyInput,
  canFinish,
  createSession,
  evaluateChars,
  finishSession,
  type PracticeResult,
  type PracticeSession,
} from "@/lib/practice";
import { playKeySound, prepareSound } from "@/lib/sound";

export interface TypingOptions {
  /** 대결처럼 시작 시각이 정해져 있으면 넘긴다 */
  startedAt?: number | null;
  /** 입력값이 바뀔 때마다 */
  onChange?: (session: PracticeSession) => void;
  /** 조합이 끝난 상태에서 목표와 똑같이 쳤을 때 한 번 */
  onComplete: (result: PracticeResult, session: PracticeSession) => void;
}

export function useTypingSession(target: string, options: TypingOptions) {
  const composingRef = useRef(false);
  const [session, setSession] = useState(() => createSession(target, options.startedAt ?? null));
  const [composing, setComposing] = useState(false);
  const [done, setDone] = useState(false);

  const handleValue = (value: string, isComposing: boolean) => {
    if (done) return;
    const at = Date.now();
    const { session: next, added } = applyInput(session, value, at);
    if (added > 0) playKeySound();
    setSession(next);
    options.onChange?.(next);
    if (canFinish(target, value, isComposing)) {
      setDone(true);
      options.onComplete(finishSession(next, at), next);
    }
  };

  const inputProps = {
    value: session.value,
    lang: "ko",
    inputMode: "text",
    enterKeyHint: "done",
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: false,
    onFocus: prepareSound,
    onPointerDown: prepareSound,
    onPaste: (e) => e.preventDefault(),
    onDrop: (e) => e.preventDefault(),
    onCompositionStart: () => {
      composingRef.current = true;
      setComposing(true);
    },
    onCompositionEnd: (e) => {
      composingRef.current = false;
      setComposing(false);
      // 마지막 글자 확정 직후 완료 판정 (예: Enter 로 조합 확정)
      handleValue(e.currentTarget.value, false);
    },
    onChange: (e) => {
      const native = e.nativeEvent as InputEvent;
      handleValue(e.target.value, composingRef.current || native.isComposing === true);
    },
    onKeyDown: (e) => {
      if (e.key !== "Enter") return;
      // 조합 중 Enter 는 IME 가 글자를 확정하도록 둔다(compositionend 에서 완료 판정).
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (canFinish(target, e.currentTarget.value, composingRef.current)) handleValue(e.currentTarget.value, false);
    },
  } satisfies ComponentProps<"input">;

  return { session, composing, done, inputProps, view: evaluateChars(target, session.value, composing) };
}

export function TypingInput({ ref, className = "", ...props }: ComponentProps<"input"> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      ref={ref}
      type="text"
      aria-label="문장 입력"
      className={`w-full rounded-xl border border-border bg-bg px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-fg read-only:bg-surface lg:px-6 lg:py-4 lg:text-2xl ${className}`}
      {...props}
    />
  );
}
