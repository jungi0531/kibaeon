"use client";

/**
 * 단어 퀴즈전 사자성어 입력 훅.
 * - 한글 IME 조합 중(composition 이벤트·isComposing·keyCode 229) Enter 처리 금지.
 * - 단계(출제 → 공개 → 다음 문제)가 바뀌면 입력값을 비우고, 이전 단계에서 시작된 조합이 늦게 끝나며
 *   남기는 글자(잔여 compositionend)와 제출 직후 다시 들어오는 마지막 글자는 버린다.
 * - 카운트다운은 따로 된 단계라 그동안 친 글자(모바일에서 키보드를 미리 열며 친 글자)는 첫 문제로 넘어가지 않는다.
 *   카운트다운에 시작한 조합이 출제 순간에도 이어지면 IME 를 깨지 않게 조합이 끝난 뒤에 비운다.
 * - 정답 공개(reveal) 중에도 입력창을 절대 disabled 하지 않아 모바일 가상 키보드가 닫히지 않게 유지한다.
 * - Enter 의 의미는 모드가 정한다(lib/quiz/input): 답 제출 / 빈 칸 넘기기 / 정답 따라 치기.
 */
import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  isCountdownInputKey,
  isImeComposingKey,
  isResidualCommit,
  isStaleCommit,
  quizEnterAction,
  quizInputValue,
  type QuizEnterAction,
  type QuizInputMode,
} from "@/lib/quiz/input";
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
  /** 지금 이어지는 조합이 시작된 단계 키(화면 값 판정용 — 아래 compositionKeyRef 와 같은 값) */
  const [composingKey, setComposingKey] = useState<string | null>(null);
  const value = quizInputValue({ draft, inputKey, composingKey });
  /** 따라 치기를 틀린 단계 키(그 단계에서만 힌트를 보여 준다) */
  const [copyMissKey, setCopyMissKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef(inputKey);
  const composingRef = useRef(false);
  /** 지금 조합이 시작된 단계 키 */
  const compositionKeyRef = useRef<string | null>(null);
  /** 이전 단계 조합이 늦게 끝날 때의 입력값: 그 뒤 따라오는 잔여 입력을 한 번 버린다 */
  const dropCommitRef = useRef<string | null>(null);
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
      setComposingKey(keyRef.current);
      submittedRef.current = null;
      // 새 조합이 시작됐으면 잔여 입력 대기는 끝(새로 친 첫 글자를 버리지 않게)
      dropCommitRef.current = null;
    },
    onCompositionEnd: (e) => {
      composingRef.current = false;
      // 이전 단계에서 시작한 조합이 지금 끝났다: 그 글자는 이번 단계 입력이 아니다
      if (compositionKeyRef.current !== null && compositionKeyRef.current !== keyRef.current) {
        dropCommitRef.current = e.currentTarget.value;
        clear();
      }
      compositionKeyRef.current = null;
      setComposingKey(null);
    },
    onChange: (e) => {
      const next = e.target.value;
      const compositionKey = compositionKeyRef.current;
      const staleComposition = composingRef.current && compositionKey !== keyRef.current;
      if (staleComposition && compositionKey !== null && isCountdownInputKey(compositionKey)) {
        // 카운트다운에 시작한 조합이 이어지는 중: 조합을 깨지 않게 그 칸에 두고, 조합이 끝나면 비운다
        setDraft({ key: compositionKey, text: next });
        return;
      }
      const staleCommit = isStaleCommit(dropCommitRef.current, next);
      const residual = value === "" && isResidualCommit(submittedRef.current, next);
      dropCommitRef.current = null;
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
