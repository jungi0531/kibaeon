"use client";

/**
 * 연습·대결 공통 타자 입력: IME 조합 처리, 자모 채점, 키 소리.
 * CLAUDE.md 의 "한글 IME 조합 처리 원칙"을 여기 한 곳에서 지킨다.
 */
import { useRef, useState, type ComponentProps, type Ref } from "react";
import {
  applyInput,
  canFinish,
  canSubmitPractice,
  createSession,
  evaluateChars,
  finishSession,
  finishPracticeSession,
  type PracticeResult,
  type PracticeSession,
} from "@/lib/practice";
import { playKeySound, prepareSound } from "@/lib/sound";

export interface TypingOptions {
  /** 대결처럼 시작 시각이 정해져 있으면 넘긴다 */
  startedAt?: number | null;
  /** 입력값이 바뀔 때마다. composing: 이 값이 아직 IME 조합 중인지 */
  onChange?: (session: PracticeSession, composing: boolean) => void;
  /** 조합이 끝난 상태에서 목표와 똑같이 쳤을 때 한 번 */
  onComplete: (result: PracticeResult, session: PracticeSession) => void;
  /**
   * 혼자 연습용: 끝까지 쳤으면(입력 글자 수 ≥ 목표 글자 수) 오타가 있어도 Enter 로 완료한다.
   * 결과는 맞은 자모만 타수로 센다. 대결은 켜지 않는다(정확히 다 쳐야 완료).
   */
  allowSubmitWithTypos?: boolean;
}

export function useTypingSession(target: string, options: TypingOptions) {
  const composingRef = useRef(false);
  /** 조합 중에 누른 Enter: 조합이 확정되면(compositionend) 제출 여부를 판단한다 */
  const enterWhileComposingRef = useRef(false);
  const allowTypos = options.allowSubmitWithTypos === true;
  const [session, setSession] = useState(() => createSession(target, options.startedAt ?? null));
  const [composing, setComposing] = useState(false);
  const [done, setDone] = useState(false);

  const complete = (next: PracticeSession, at: number) => {
    setDone(true);
    options.onComplete(allowTypos ? finishPracticeSession(next, at) : finishSession(next, at), next);
  };

  const handleValue = (value: string, isComposing: boolean) => {
    if (done) return;
    const at = Date.now();
    const { session: next, added } = applyInput(session, value, at);
    if (added > 0) playKeySound();
    setSession(next);
    options.onChange?.(next, isComposing);
    if (canFinish(target, value, isComposing)) complete(next, at);
  };

  /** Enter 제출: 정확히 같으면 완료, 연습에서는 끝까지 쳤으면 오타가 있어도 완료 */
  const submitByEnter = (value: string) => {
    if (done) return;
    const at = Date.now();
    const { session: next } = applyInput(session, value, at);
    if (canFinish(target, value, false) || (allowTypos && canSubmitPractice(target, value, false))) {
      setSession(next);
      options.onChange?.(next, false);
      complete(next, at);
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
      const enter = enterWhileComposingRef.current;
      enterWhileComposingRef.current = false;
      // 마지막 글자 확정 직후 완료 판정 (예: Enter 로 조합 확정)
      if (enter && allowTypos) submitByEnter(e.currentTarget.value);
      else handleValue(e.currentTarget.value, false);
    },
    onChange: (e) => {
      const native = e.nativeEvent as InputEvent;
      handleValue(e.target.value, composingRef.current || native.isComposing === true);
    },
    onKeyDown: (e) => {
      if (e.key !== "Enter") return;
      // 조합 중 Enter 는 IME 가 글자를 확정하도록 둔다(compositionend 에서 완료 판정).
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        enterWhileComposingRef.current = true;
        return;
      }
      e.preventDefault();
      submitByEnter(e.currentTarget.value);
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
      className={`paper-field w-full px-4 py-3 font-sans text-plain-lg font-normal outline-none read-only:bg-bg lg:px-6 lg:py-4 lg:text-plain-2xl ${className}`}
      {...props}
    />
  );
}
