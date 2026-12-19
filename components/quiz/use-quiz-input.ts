"use client";

/**
 * 단어 퀴즈전 사자성어 입력 훅.
 * - 한글 IME 조합 중(composition 이벤트·isComposing·keyCode 229) Enter 처리 금지.
 * - 단계(출제 → 공개 → 다음 문제)가 바뀌면 입력값을 비우고, 이전 단계에서 시작된 조합이 늦게 끝나며
 *   남기는 글자(잔여 compositionend)와 제출 직후 다시 들어오는 마지막 글자는 버린다.
 * - 정답 공개(reveal) 중에도 입력창을 절대 disabled 하지 않아 모바일 가상 키보드가 닫히지 않게 유지한다.
 * - Enter 의 의미는 모드가 정한다(lib/quiz/input): 답 제출 / 빈 칸 넘기기 / 정답 따라 치기.
 */
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { isImeComposingKey, isResidualCommit, quizEnterAction, type QuizEnterAction, type QuizInputMode } from "@/lib/quiz/input";
import type { SubmitCopyResult } from "@/lib/quiz/engine";
import { playKeySound, prepareSound } from "@/lib/sound";

export type CopyOutcome = SubmitCopyResult["kind"];

export function useQuizInput({
  inputKey,
  mode,
  onSubmit,
  onSkip,
  onCopy,
}: {
  /** 판·문제·단계 키(lib/quiz/input 의 quizInputKey) */
  inputKey: string;
  mode: QuizInputMode;
  onSubmit: (text: string) => void;
  onSkip: () => void;
  onCopy: (text: string) => CopyOutcome;
}) {
  const [draft, setDraft] = useState<{ key: string; text: string }>({ key: inputKey, text: "" });
  const value = draft.key === inputKey ? draft.text : "";
  /** 따라 치기를 틀린 단계 키(그 단계에서만 힌트를 보여 준다) */
  const [copyMissKey, setCopyMissKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef(inputKey);
  const composingRef = useRef(false);
  /** 지금 조합이 시작된 단계 키 */
  const compositionKeyRef = useRef<string | null>(null);
  /** 이전 단계 조합이 늦게 끝나 남긴 글자를 한 번 버린다 */
  const dropNextCommitRef = useRef(false);
  /** 방금 제출해 비운 글(잔여 commit 판정용) */
  const submittedRef = useRef<string | null>(null);

  useEffect(() => {
    keyRef.current = inputKey;
    // 새 단계의 첫 글자가 직전 제출 글의 마지막 글자와 같아도 잔여 commit 으로 삼키지 않게 비운다
    submittedRef.current = null;
    // 단계 전환 시 포커스 유지(모바일 가상 키보드 닫힘 방지)
    inputRef.current?.focus();
  }, [inputKey]);

  const clear = () => setDraft({ key: keyRef.current, text: "" });

  const run = (action: QuizEnterAction, raw: string) => {
    const text = raw.trim();
    if (action === "submit") {
      onSubmit(text);
      submittedRef.current = text;
      clear();
    } else if (action === "skip") {
      onSkip();
    } else if (action === "copy") {
      const outcome = onCopy(text);
      if (outcome === "ignored") return;
      submittedRef.current = text;
      clear();
      setCopyMissKey(outcome === "wrong" ? keyRef.current : null);
    }
  };

  const inputProps: ComponentProps<"input"> = {
    ref: inputRef,
    value,
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: false,
    enterKeyHint: mode === "answer" || mode === "copy" ? "send" : "next",
    onFocus: () => prepareSound(),
    onPointerDown: () => prepareSound(),
    onCompositionStart: () => {
      composingRef.current = true;
      compositionKeyRef.current = keyRef.current;
      submittedRef.current = null;
    },
    onCompositionEnd: () => {
      composingRef.current = false;
      // 이전 단계에서 시작한 조합이 지금 끝났다: 그 글자는 이번 단계 입력이 아니다
      if (compositionKeyRef.current !== null && compositionKeyRef.current !== keyRef.current) {
        dropNextCommitRef.current = true;
        clear();
      }
      compositionKeyRef.current = null;
    },
    onChange: (e) => {
      const next = e.target.value;
      const staleComposition = composingRef.current && compositionKeyRef.current !== keyRef.current;
      const staleCommit = dropNextCommitRef.current && Array.from(next).length <= 1;
      const residual = value === "" && isResidualCommit(submittedRef.current, next);
      dropNextCommitRef.current = false;
      submittedRef.current = null;
      if (staleComposition || staleCommit || residual) {
        clear();
        return;
      }
      if (next.length > value.length) playKeySound();
      setDraft({ key: keyRef.current, text: next });
    },
    onKeyDown: (e) => {
      if (e.key !== "Enter") return;
      if (isImeComposingKey({ composing: composingRef.current, isComposing: e.nativeEvent.isComposing, keyCode: e.keyCode })) {
        return;
      }
      e.preventDefault();
      run(quizEnterAction(mode, e.currentTarget.value), e.currentTarget.value);
    },
  };

  /** 제출 키캡(폼 submit). 조합 중이면 무시 */
  const submitFromButton = () => {
    if (!composingRef.current) run(quizEnterAction(mode, value), value);
    inputRef.current?.focus();
  };

  return { value, inputRef, inputProps, submitFromButton, copyMissed: copyMissKey === inputKey };
}
