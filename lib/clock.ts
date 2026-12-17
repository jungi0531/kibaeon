/**
 * 화면 시계(경과 시간·남은 초) 갱신 판단용 순수 로직.
 *
 * 훅은 매 애니메이션 프레임마다 step(Date.now()) 를 부르고, true 일 때만 setState 한다.
 * "화면에 보이는 문자열(키)이 바뀌었는가"로 판단하므로 toFixed(1) 반올림 경계와 어긋나지 않는다.
 * 기록 시간은 여기서 계산하지 않는다(타임스탬프 차이로 따로 계산).
 */
import { formatSeconds } from "./practice";

export type ClockKeyOf = (now: number) => string;

export interface DisplayTicker {
  /** 이 시각의 표시 키가 직전 step 과 다르면 true(첫 step 은 항상 true) */
  step: (now: number) => boolean;
}

export const createDisplayTicker = (keyOf: ClockKeyOf): DisplayTicker => {
  let last: string | null = null;
  return {
    step: (now) => {
      const key = keyOf(now);
      if (key === last) return false;
      last = key;
      return true;
    },
  };
};

/** 혼자 연습 화면의 시간 표시 키 = 화면에 그리는 문자열 그대로 */
export const practiceClockKey = (startedAt: number | null, now: number): string =>
  formatSeconds(startedAt === null ? 0 : now - startedAt);

/** 혼자 연습 시계는 첫 입력 후 ~ 완료 전에만 돈다 */
export const practiceClockActive = (startedAt: number | null, finished: boolean): boolean =>
  startedAt !== null && !finished;
