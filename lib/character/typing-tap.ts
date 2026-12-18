import type { Side } from "./pose";

/** n 번째 키(1부터) → 두드릴 팔. 홀수 왼팔, 짝수 오른팔. 이상한 값은 왼팔 */
export const tapSide = (keystroke: number): Side => {
  const n = Math.floor(keystroke);
  return Number.isFinite(n) && n > 0 && n % 2 === 0 ? "right" : "left";
};
