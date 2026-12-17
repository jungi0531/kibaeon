/**
 * 사람이 칠 수 있는 기록인지.
 * - 한국어 최고 타수는 대략 분당 1000타 안팎이라, 그보다 넉넉히 위인 1200타/분을 상한으로 둔다.
 * - 문장 하나를 1초 안에 끝내는 것도 사람으로 보기 어렵다(타이머가 늦게 시작된 경우 등).
 * 저장 전(클라이언트)과 기록 표시·집계에서 함께 쓴다.
 */
export const MAX_PLAUSIBLE_WPM = 1200;
export const MIN_PLAUSIBLE_TIME_MS = 1000;

export const isPlausibleResult = (wpm: number | null, timeMs: number | null): boolean => {
  if (wpm === null || timeMs === null) return true; // 완주하지 않은 대결 기록은 수치가 없다
  return wpm <= MAX_PLAUSIBLE_WPM && (wpm === 0 || timeMs >= MIN_PLAUSIBLE_TIME_MS);
};
