"use client";

/**
 * 배터리 쟁탈전 단어 입력. CLAUDE.md 의 "한글 IME 조합 처리 원칙"을 따른다.
 * - 입력값의 진실은 <input> 의 value. 매 input 마다 value 전체를 보이는 단어들과 다시 비교한다.
 * - 조합 중(composition 이벤트·isComposing·keyCode 229)에는 절대 제출하지 않는다.
 * - 조합이 끝난 상태에서 보이는 단어와 정확히 같으면 바로 제출(대결의 자동 완료와 같다). Enter 도 같은 판정.
 * - readOnly(관전·탈락)와 canSubmit(경기 중)은 따로 받는다(lib/battery/input-lock.ts). 카운트다운 중에는 입력창을 열어 두어
 *   iOS 에서 미리 탭해 키보드를 띄울 수 있게 하되, 제출은 막는다. 경기가 시작되는 순간 그동안 친 글자는 비운다
 *   (조합 중이면 IME 를 깨지 않게 조합이 끝난 뒤에 비운다).
 */
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { countJamo } from "@/lib/hangul";
import { playKeySound, prepareSound } from "@/lib/sound";
import { countdownLeftover } from "@/lib/battery/input-lock";
import { enterSubmits, submitTarget } from "@/lib/battery/match";

export function useWordInput(
  words: readonly string[],
  onSubmit: (word: string) => void,
  { readOnly, canSubmit }: { readOnly: boolean; canSubmit: boolean },
) {
  const [value, setValue] = useState("");
  const [composing, setComposing] = useState(false);
  /** 카운트다운 중 조합하던 글자를 조합이 끝나면 비워야 함 */
  const [pendingClear, setPendingClear] = useState(false);
  // 제출 불가 → 가능(경기 시작) 전환: 렌더 중 상태 조정(effect 로 한 박자 늦게 비우지 않는다)
  const [prevCanSubmit, setPrevCanSubmit] = useState(canSubmit);
  if (prevCanSubmit !== canSubmit) {
    setPrevCanSubmit(canSubmit);
    if (canSubmit) {
      const leftover = countdownLeftover(value, composing);
      if (leftover === "clear") setValue("");
      if (leftover === "defer") setPendingClear(true);
    }
  }
  const composingRef = useRef(false);
  const wordsRef = useRef(words);
  useEffect(() => {
    wordsRef.current = words;
  }, [words]);
  /** 방금 제출한 단어. 일부 브라우저(Safari)는 compositionend 뒤에 같은 값으로 input 을 한 번 더 보낸다 */
  const justSubmittedRef = useRef<string | null>(null);

  const trySubmit = (next: string, isComposing: boolean): boolean => {
    if (!canSubmit || pendingClear) return false;
    const word = submitTarget(next, isComposing, wordsRef.current);
    if (!word) return false;
    justSubmittedRef.current = word;
    setValue("");
    onSubmit(word);
    return true;
  };

  const handleValue = (next: string, isComposing: boolean) => {
    if (pendingClear && !isComposing) {
      // 카운트다운 중 조합하던 글자가 확정됨 → 제출하지 않고 비운다. Safari 가 같은 값으로 input 을 한 번 더 보내면 그것도 삼킨다
      setPendingClear(false);
      justSubmittedRef.current = next.trim() || null;
      setValue("");
      return;
    }
    if (justSubmittedRef.current !== null && !isComposing && next.trim() === justSubmittedRef.current) {
      justSubmittedRef.current = null;
      setValue("");
      return;
    }
    justSubmittedRef.current = null;
    if (countJamo(next) > countJamo(value)) playKeySound();
    setValue(next);
    trySubmit(next, isComposing);
  };

  const inputProps = {
    value,
    lang: "ko",
    inputMode: "text",
    enterKeyHint: "send",
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: false,
    readOnly,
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
      handleValue(e.currentTarget.value, false);
    },
    onChange: (e) => {
      const native = e.nativeEvent as InputEvent;
      const isComposing = composingRef.current || native.isComposing === true;
      if (composing !== isComposing) setComposing(isComposing);
      handleValue(e.target.value, isComposing);
    },
    onKeyDown: (e) => {
      // 조합 중 Enter 는 IME 가 글자를 확정하게 둔다(확정되면 compositionend 에서 다시 판정). onChange 처럼 composingRef 도 본다
      const submit = enterSubmits({
        key: e.key,
        nativeComposing: e.nativeEvent.isComposing,
        keyCode: e.keyCode,
        composing: composingRef.current,
      });
      if (!submit) return;
      e.preventDefault();
      trySubmit(e.currentTarget.value, false);
    },
  } satisfies ComponentProps<"input">;

  return { value, composing, inputProps };
}
