/** 모달 안 포커스 가두기: 포커스할 수 있는 요소 고르기 + Tab/Shift+Tab 순환 계산 */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]",
]
  // tabindex=-1 은 Tab 으로 가지 않는다(예: 라디오 그룹의 고르지 않은 칸)
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(", ");

/**
 * 지금 포커스 위치(current, 목록 밖이면 -1)에서 Tab(shift=false)·Shift+Tab(shift=true)을 눌렀을 때 갈 자리.
 * 끝에서는 반대쪽 끝으로 돈다. 목록이 비면 -1.
 */
export const nextFocusIndex = (current: number, count: number, shift: boolean): number => {
  if (!Number.isInteger(count) || count <= 0) return -1;
  const inside = Number.isInteger(current) && current >= 0 && current < count;
  if (!inside) return shift ? count - 1 : 0;
  return (current + (shift ? -1 : 1) + count) % count;
};
