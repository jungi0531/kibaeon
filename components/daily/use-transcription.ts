"use client";

/**
 * 필사 입력(여러 줄 textarea) — CLAUDE.md 의 "한글 IME 조합 처리 원칙"을 따른다.
 * - 조합 상태는 composition 이벤트·InputEvent.isComposing 으로 판단하고, 조합 중 글자는 오타로 칠하지 않는다(evaluateChars).
 * - 입력값의 진실은 textarea 의 실제 value. 매 입력마다 value 전체를 목표와 다시 비교한다(모바일 IME 대비).
 * - 완료는 조합이 끝난 상태에서 value === 목표일 때만(canFinish).
 * - 붙여넣기·끌어 놓기는 막고, 조합 중이 아닌 Enter 는 줄바꿈이 생기지 않게 막는다(조합 중 Enter 는 IME 가 확정하게 둔다).
 * 타수·시간은 재지 않는다. 진행은 글자 수로만 보여 준다.
 */
import { useRef, useState, type ComponentProps } from "react";
import { applyInput, canFinish, createSession, evaluateChars } from "@/lib/practice";
import { isPasteOrDropInputType, stripLineBreaks, transcriptionProgress } from "@/lib/daily/transcription";

export interface TranscriptionOptions {
  /** 처음 한 글자를 쳤을 때 한 번 */
  onStart?: () => void;
  /** 자모가 늘어날 때마다(키 소리) */
  onKey?: () => void;
  /** 조합을 끝내고 목표와 똑같이 썼을 때 한 번 */
  onComplete: () => void;
  /** 포커스·누름 때 소리 준비(사용자 제스처 안) */
  onPrepare?: () => void;
}

export function useTranscription(target: string, options: TranscriptionOptions) {
  const composingRef = useRef(false);
  const startedRef = useRef(false);
  const [session, setSession] = useState(() => createSession(target));
  const [composing, setComposing] = useState(false);
  const [done, setDone] = useState(false);

  const handleValue = (raw: string, isComposing: boolean) => {
    if (done) return;
    const value = stripLineBreaks(raw);
    const { session: next, added } = applyInput(session, value, Date.now());
    if (!startedRef.current && value.length > 0) {
      startedRef.current = true;
      options.onStart?.();
    }
    if (added > 0) options.onKey?.();
    setSession(next);
    if (canFinish(target, value, isComposing)) {
      setDone(true);
      options.onComplete();
    }
  };

  const textareaProps = {
    value: session.value,
    lang: "ko",
    inputMode: "text",
    enterKeyHint: "done",
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: false,
    readOnly: done,
    onFocus: options.onPrepare,
    onPointerDown: options.onPrepare,
    onPaste: (e) => e.preventDefault(),
    onDrop: (e) => e.preventDefault(),
    // 모바일 키보드의 붙여넣기 제안 등은 paste 이벤트 없이 beforeinput 으로만 온다
    onBeforeInput: (e) => {
      if (isPasteOrDropInputType((e.nativeEvent as InputEvent).inputType)) e.preventDefault();
    },
    onCompositionStart: () => {
      composingRef.current = true;
      setComposing(true);
    },
    onCompositionEnd: (e) => {
      composingRef.current = false;
      setComposing(false);
      // 마지막 글자가 확정된 직후 완료 판정
      handleValue(e.currentTarget.value, false);
    },
    onChange: (e) => {
      const native = e.nativeEvent as InputEvent;
      handleValue(e.target.value, composingRef.current || native.isComposing === true);
    },
    onKeyDown: (e) => {
      if (e.key !== "Enter") return;
      // 조합 중 Enter 는 IME 가 글자를 확정하도록 둔다
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
    },
  } satisfies ComponentProps<"textarea">;

  return {
    done,
    composing,
    textareaProps,
    view: evaluateChars(target, session.value, composing),
    progress: transcriptionProgress(target, session.value),
  };
}
