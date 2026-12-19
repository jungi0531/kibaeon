/**
 * 배터리 쟁탈전 입력창 판정(순수).
 * iOS Safari 는 readOnly 입력창을 탭해도 가상 키보드를 띄우지 않고, 제스처 밖의 비동기 focus() 로도 띄우지 않는다.
 * 그래서 "입력 잠금(readOnly)"과 "제출 허용"을 나눈다: 카운트다운 중에도 참가자·생존이면 입력창을 열어 두어
 * 미리 탭해서 키보드를 띄울 수 있게 하고, 제출만 경기 시작 뒤로 미룬다.
 */
import type { BatteryPhase } from "./room";

export interface BatteryInputLock {
  /** 입력창 readOnly(관전자·탈락자 등). disabled 는 쓰지 않는다(모바일 키보드가 닫힘) */
  readOnly: boolean;
  /** 단어 일치 자동 제출·Enter 제출 허용 */
  canSubmit: boolean;
}

export const batteryInputLock = ({ phase, isPlayer, alive }: { phase: BatteryPhase; isPlayer: boolean; alive: boolean }): BatteryInputLock => {
  const participant = isPlayer && alive;
  const open = participant && (phase === "countdown" || phase === "playing");
  return { readOnly: !open, canSubmit: open && phase === "playing" };
};

/**
 * 경기가 시작되는 순간(제출 불가 → 가능) 카운트다운 중 친 글자를 어떻게 할지.
 * 조합 중에 값을 강제로 바꾸면 IME 가 깨지므로 조합이 끝난 뒤로 미룬다.
 */
export const countdownLeftover = (value: string, composing: boolean): "none" | "clear" | "defer" => {
  if (value === "") return "none";
  return composing ? "defer" : "clear";
};

/**
 * 경기 화면 빈 곳을 눌렀을 때 입력창에 포커스할지(사용자 제스처 안에서 동기 focus → iOS 키보드가 열린다).
 * 입력창·버튼 같은 상호작용 요소 위는 기본 동작 그대로, 마우스는 건드리지 않는다(데스크톱 텍스트 선택 유지).
 */
export const tapFocusesInput = ({ canFocus, pointerType, onInteractive }: { canFocus: boolean; pointerType: string; onInteractive: boolean }): boolean =>
  canFocus && !onInteractive && pointerType !== "mouse";

/** 입력창 안내 문구. coarse: 터치 기기(pointer: coarse) — 390px 에서 잘리지 않게 짧게 */
export const batteryInputPlaceholder = ({ phase, isPlayer, out, coarse }: { phase: BatteryPhase; isPlayer: boolean; out: boolean; coarse: boolean }): string => {
  if (!isPlayer) return "구경 중이에요";
  if (out) return "방전됐어요. 남은 경기를 지켜봐요";
  if (phase === "countdown") return coarse ? "탭해서 키보드를 미리 열어 두세요" : "곧 시작해요…";
  return "단어를 치고 Enter";
};
