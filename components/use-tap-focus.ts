"use client";

/**
 * 게임 화면 빈 곳 탭 → 사용자 제스처 안에서 입력창 동기 focus(iOS 는 이때만 가상 키보드를 연다).
 * 입력창·버튼 위는 기본 동작 그대로, 마우스는 건드리지 않는다(판정은 lib/input-lock.ts 의 tapFocusesInput).
 * 배터리·맞대결 게임 영역 루트에 onPointerDown/onMouseDown 으로 건다.
 */
import { useRef, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { tapFocusesInput } from "@/lib/input-lock";

/** 탭 포커스를 양보할 상호작용 요소(입력창 자체 포함) */
const INTERACTIVE = "input, textarea, select, button, a[href], label, [role='button'], [contenteditable='true'], [tabindex]:not([tabindex='-1'])";

export function useTapFocus(inputRef: RefObject<HTMLInputElement | null>, canFocus: boolean) {
  const tapFocusedRef = useRef(false);
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    const onInteractive = e.target instanceof Element && e.target.closest(INTERACTIVE) !== null;
    tapFocusedRef.current = tapFocusesInput({ canFocus, pointerType: e.pointerType, onInteractive });
    if (tapFocusedRef.current) inputRef.current?.focus({ preventScroll: true });
  };
  // 탭 뒤 따라오는 호환 mousedown 이 방금 준 포커스를 body 로 빼앗지 않게(터치 탭에만, 마우스 드래그 선택은 그대로)
  const onMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (!tapFocusedRef.current) return;
    tapFocusedRef.current = false;
    e.preventDefault();
  };
  return { onPointerDown, onMouseDown };
}
