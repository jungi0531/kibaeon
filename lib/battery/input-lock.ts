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

// 카운트다운 잔여 글자 정리·빈 곳 탭 포커스 판정은 맞대결과 공유한다(lib/input-lock.ts)
export { countdownLeftover, tapFocusesInput } from "@/lib/input-lock";

/** 입력창 안내 문구. coarse: 터치 기기(pointer: coarse) — 390px 에서 잘리지 않게 짧게 */
export const batteryInputPlaceholder = ({ phase, isPlayer, out, coarse }: { phase: BatteryPhase; isPlayer: boolean; out: boolean; coarse: boolean }): string => {
  if (!isPlayer) return "구경 중이에요";
  if (out) return "방전됐어요. 남은 경기를 지켜봐요";
  if (phase === "countdown") return coarse ? "탭해서 키보드를 미리 열어 두세요" : "곧 시작해요…";
  return "단어를 치고 Enter";
};
