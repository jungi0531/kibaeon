"use client";

/**
 * 단어 퀴즈전 사자성어 입력 훅.
 * - 한글 IME 조합 중(composition 이벤트·isComposing·keyCode 229) Enter 제출 금지.
 * - 정답 공개(reveal) 중에도 입력창을 절대 disabled 하지 않아 모바일 가상 키보드가 닫히지 않게 유지한다.
 * - reveal 중 Enter만 무시하고, 다음 문제 전환 시 입력값만 비운다.
 */
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { playKeySound, prepareSound } from "@/lib/sound";

export function useQuizInput({
  questionKey,
  canSubmit,
  onSubmit,
}: {
  questionKey: string;
  canSubmit: boolean;
  onSubmit: (text: string) => void;
}) {
  const [draft, setDraft] = useState<{ key: string; text: string }>({ key: questionKey, text: "" });
  const value = draft.key === questionKey ? draft.text : "";
  const inputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);

  // 문제 전환 시 포커스 유지(모바일 가상 키보드 닫힘 방지)
  useEffect(() => {
    inputRef.current?.focus();
  }, [questionKey]);

  const submitCurrent = (raw: string) => {
    if (!canSubmit) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    setDraft({ key: questionKey, text: "" });
  };

  const inputProps: ComponentProps<"input"> = {
    ref: inputRef,
    value,
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: false,
    enterKeyHint: "send",
    onFocus: () => prepareSound(),
    onPointerDown: () => prepareSound(),
    onCompositionStart: () => {
      composingRef.current = true;
    },
    onCompositionEnd: () => {
      composingRef.current = false;
    },
    onChange: (e) => {
      const next = e.target.value;
      if (next.length > value.length) playKeySound();
      setDraft({ key: questionKey, text: next });
    },
    onKeyDown: (e) => {
      if (e.key !== "Enter") return;
      if (composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      submitCurrent(e.currentTarget.value);
    },
  };

  const submitFromButton = () => {
    submitCurrent(value);
    inputRef.current?.focus();
  };

  return { value, inputRef, inputProps, submitFromButton };
}
