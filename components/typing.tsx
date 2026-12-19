"use client";

/**
 * 연습·대결 공통 타자 입력: IME 조합 처리, 자모 채점, 키 소리.
 * CLAUDE.md 의 "한글 IME 조합 처리 원칙"을 여기 한 곳에서 지킨다.
 * - accepting(기본 true)이 false 인 동안(대결 카운트다운)은 입력창에 친 글자를 화면에만 두고 세션
 *   (글자 수·타수·진행도·오타·완료)에 반영하지 않는다. iOS 에서 미리 탭해 키보드를 열어 둘 수 있게 하려는 것.
 *   true 로 바뀌는 순간 그 글자는 비운다(조합 중이면 IME 를 깨지 않게 조합이 끝난 뒤에, lib/input-lock.ts).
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
import { countJamo } from "@/lib/hangul";
import { countdownInputRoute, countdownLeftover } from "@/lib/input-lock";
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
  /** 입력을 세션에 반영할지(기본 true). 대결 카운트다운 중에는 false: 입력창은 열어 두되 세는 건 시작 뒤부터 */
  accepting?: boolean;
}

export function useTypingSession(target: string, options: TypingOptions) {
  const composingRef = useRef(false);
  /** 조합 중에 누른 Enter: 조합이 확정되면(compositionend) 제출 여부를 판단한다 */
  const enterWhileComposingRef = useRef(false);
  const allowTypos = options.allowSubmitWithTypos === true;
  const [session, setSession] = useState(() => createSession(target, options.startedAt ?? null));
  const [composing, setComposing] = useState(false);
  const [done, setDone] = useState(false);

  // 카운트다운 중 친 글자(세션 밖). 반영 불가 → 가능 전환은 렌더 중 상태 조정(effect 로 한 박자 늦게 비우지 않는다)
  const accepting = options.accepting ?? true;
  const [draft, setDraft] = useState("");
  /** 시작 순간 조합 중이던 글자를 조합이 끝나면 비워야 함 */
  const [pendingClear, setPendingClear] = useState(false);
  const [prevAccepting, setPrevAccepting] = useState(accepting);
  if (prevAccepting !== accepting) {
    setPrevAccepting(accepting);
    if (accepting) {
      const leftover = countdownLeftover(draft, composing);
      if (leftover === "clear") setDraft("");
      if (leftover === "defer") setPendingClear(true);
    }
  }
  const showDraft = !done && (!accepting || pendingClear);
  /** 방금 비운 카운트다운 글자: Safari 가 같은 값으로 input 을 한 번 더 보내면 삼킨다 */
  const clearedRef = useRef<string | null>(null);

  const complete = (next: PracticeSession, at: number) => {
    setDone(true);
    options.onComplete(allowTypos ? finishPracticeSession(next, at) : finishSession(next, at), next);
  };

  const handleValue = (value: string, isComposing: boolean) => {
    if (done) return;
    const route = countdownInputRoute({ accepting, pendingClear, composing: isComposing });
    if (route === "draft") {
      if (countJamo(value) > countJamo(draft)) playKeySound();
      setDraft(value);
      return;
    }
    if (route === "clear") {
      setPendingClear(false);
      setDraft("");
      clearedRef.current = value === "" ? null : value;
      return;
    }
    const cleared = clearedRef.current;
    clearedRef.current = null;
    if (cleared !== null && !isComposing && value === cleared) return;
    const at = Date.now();
    const { session: next, added } = applyInput(session, value, at);
    if (added > 0) playKeySound();
    setSession(next);
    options.onChange?.(next, isComposing);
    if (canFinish(target, value, isComposing)) complete(next, at);
  };

  /** Enter 제출: 정확히 같으면 완료, 연습에서는 끝까지 쳤으면 오타가 있어도 완료 */
  const submitByEnter = (value: string) => {
    if (done || showDraft) return;
    const at = Date.now();
    const { session: next } = applyInput(session, value, at);
    if (canFinish(target, value, false) || (allowTypos && canSubmitPractice(target, value, false))) {
      setSession(next);
      options.onChange?.(next, false);
      complete(next, at);
    }
  };

  const inputProps = {
    value: showDraft ? draft : session.value,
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
