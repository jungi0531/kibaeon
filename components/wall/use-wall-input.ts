"use client";

/**
 * 벽 뚫기 입력. CLAUDE.md 의 "한글 IME 조합 처리 원칙"을 따르되, 벽 뚫기만의 규칙이 있다.
 * - 입력값의 진실은 <input> 의 value. 매 input 마다 value 전체를 문 표기와 다시 비교한다(keydown 의 key 로 글자를 만들지 않음).
 * - 조합 중이어도 value 가 어느 문 표기와 정확히 같아지는 순간 확정한다(onAttempt). 데이터 불변식(접두어 충돌 없음)이 오확정을 막는다.
 * - 벽 전환 때 키보드를 유지하려고 blur()·readOnly·disabled 를 절대 쓰지 않는다.
 *   대신 lib/wall/ime-guard.ts 상태 머신이 IME 에 남은 조합 잔여·Safari 메아리를 걸러 다음 벽 첫 글자에 섞이지 않게 한다.
 * - Enter·Space: 조합 중이면 IME 에 맡긴다(단축키로 쓰지 않음). 조합이 끝났으면 충돌 피드백 넘기기 또는 보조 확정.
 *   일반 글자 키로는 넘기지 않는다.
 */
import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { countJamo } from "@/lib/hangul";
import { playKeySound, prepareSound } from "@/lib/sound";
import {
  INITIAL_IME_GUARD,
  alreadySubmitted,
  deferDiscard,
  filterInput,
  inputIsComposing,
  leftoverOnWallChange,
  markSubmitted,
} from "@/lib/wall/ime-guard";

export interface WallInputHandlers {
  /** 지금 벽 키(벽마다 다름) */
  getWallKey: () => string;
  /** value 로 확정을 시도. 문과 정확히 같아 받아들였으면 true */
  onAttempt: (text: string) => boolean;
  /** 충돌 피드백 넘기기를 시도(Enter·Space). 넘겼거나 넘길 상황이면 true */
  onSkipKey: () => boolean;
}

const isComposingKey = (e: { nativeEvent: KeyboardEvent; keyCode: number }, composing: boolean) =>
  composing || e.nativeEvent.isComposing || e.keyCode === 229;

export function useWallInput(handlers: WallInputHandlers) {
  const [value, setValue] = useState("");
  const [composing, setComposing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const valueRef = useRef("");
  const guardRef = useRef(INITIAL_IME_GUARD);
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  const show = (next: string) => {
    valueRef.current = next;
    setValue(next);
  };

  const attempt = (text: string, isComposing: boolean) => {
    const { getWallKey, onAttempt } = handlersRef.current;
    const wallKey = getWallKey();
    if (alreadySubmitted(guardRef.current, wallKey) || !text.trim()) return;
    if (!onAttempt(text)) return;
    guardRef.current = markSubmitted(guardRef.current, { text: text.trim(), wallKey, composing: isComposing });
    show("");
  };

  const handleValue = (raw: string, isComposing: boolean) => {
    const filtered = filterInput(guardRef.current, { value: raw, composing: isComposing });
    guardRef.current = filtered.state;
    if (countJamo(filtered.value) > countJamo(valueRef.current)) playKeySound();
    show(filtered.value);
    if (filtered.canResolve) attempt(filtered.value, isComposing);
  };

  /** 새 벽이 나올 때(rAF·이벤트 안에서 부른다). 남은 글자는 비우되, 조합 중이면 조합이 끝난 뒤에 비운다 */
  const resetForWall = useCallback(() => {
    const leftover = leftoverOnWallChange(valueRef.current, composingRef.current);
    if (leftover === "clear") show("");
    if (leftover === "defer") guardRef.current = deferDiscard(guardRef.current);
  }, []);

  /** 무대를 눌렀을 때 등: 키보드를 유지하려고 입력창에 다시 포커스 */
  const focus = useCallback(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const inputProps = {
    ref: inputRef,
    value,
    lang: "ko",
    inputMode: "text",
    enterKeyHint: "go",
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
      handleValue(e.currentTarget.value, false);
    },
    onChange: (e) => {
      const native = e.nativeEvent as InputEvent;
      const isComposing = inputIsComposing({
        remembered: composingRef.current,
        nativeIsComposing: native.isComposing === true,
        inputType: native.inputType,
      });
      composingRef.current = isComposing;
      if (composing !== isComposing) setComposing(isComposing);
      handleValue(e.target.value, isComposing);
    },
    onKeyDown: (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (isComposingKey(e, composingRef.current)) return;
      e.preventDefault();
      if (handlersRef.current.onSkipKey()) return;
      attempt(e.currentTarget.value, false);
    },
  } satisfies ComponentProps<"input">;

  return { value, composing, inputProps, resetForWall, focus };
}
