/**
 * 맞대결 입력창 판정(순수). 배터리(lib/battery/input-lock.ts)와 같은 원칙:
 * 입력 잠금(readOnly)과 입력 허용(accepting)을 나눠, 카운트다운 중에도 입력창을 열어 두어 iOS 에서 미리 탭해
 * 키보드를 띄울 수 있게 하고, 입력이 세션(타수·진행도·오타·완료)에 반영되는 것만 경기 시작 뒤로 미룬다.
 */
import type { Phase } from "./machine";

export interface DuelInputLock {
  /** 입력창 readOnly(완주·경기 밖). disabled 는 쓰지 않는다(모바일 키보드가 닫힘) */
  readOnly: boolean;
  /** 입력을 세션에 반영(진행도 전송·오타 기록·완료 판정) */
  accepting: boolean;
}

export const duelInputLock = ({ phase, done }: { phase: Phase; done: boolean }): DuelInputLock => {
  const open = !done && (phase === "countdown" || phase === "playing");
  return { readOnly: !open, accepting: open && phase === "playing" };
};

/** 입력창 안내 문구. coarse: 터치 기기(pointer: coarse) — 390px 에서 잘리지 않게 짧게 */
export const duelInputPlaceholder = ({ phase, done, coarse }: { phase: Phase; done: boolean; coarse: boolean }): string => {
  if (done) return "완주했어요!";
  if (phase === "countdown") return coarse ? "탭해서 키보드를 미리 열어 두세요" : "곧 시작해요…";
  return "위 문장을 따라 쳐 보세요";
};
