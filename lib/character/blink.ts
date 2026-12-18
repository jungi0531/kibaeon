/** 눈 깜빡임 예약 (순수). 난수는 주입한다 */

export const BLINK_MIN_MS = 2000;
export const BLINK_MAX_MS = 6000;
export const DOUBLE_BLINK_CHANCE = 0.2;
/** 만화처럼 짧게 감는다 */
export const BLINK_CLOSED_MS = 90;
/** 두 번 깜빡일 때 사이 */
export const BLINK_GAP_MS = 110;

export interface BlinkPlan {
  delayMs: number;
  count: 1 | 2;
}

const unit = (value: number): number => (Number.isNaN(value) ? 0 : Math.min(1, Math.max(0, value)));

export const nextBlink = (random: () => number): BlinkPlan => {
  const delayMs = Math.round(BLINK_MIN_MS + unit(random()) * (BLINK_MAX_MS - BLINK_MIN_MS));
  const roll = random();
  const count = !Number.isNaN(roll) && unit(roll) < DOUBLE_BLINK_CHANCE ? 2 : 1;
  return { delayMs, count };
};

export interface BlinkStep {
  atMs: number;
  closed: boolean;
}

export const blinkTimeline = (count: 1 | 2): BlinkStep[] => {
  const once = (start: number): BlinkStep[] => [
    { atMs: start, closed: true },
    { atMs: start + BLINK_CLOSED_MS, closed: false },
  ];
  return count === 1 ? once(0) : [...once(0), ...once(BLINK_CLOSED_MS + BLINK_GAP_MS)];
};
