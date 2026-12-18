/** 마우스 패럴랙스: 포인터 위치 + 요소 영역 + 깊이 → 이동량(px). 요소 가운데 0, 가장자리 ±depth */
export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round2 = (v: number) => Math.round(v * 100) / 100 + 0; // -0 → 0

/** -1..1 로 정규화한 포인터 위치 */
const axis = (pointer: number, start: number, size: number) => clamp(((pointer - start) / size) * 2 - 1, -1, 1);

export const parallaxOffset = (pointer: Point, rect: Rect, depth: number): Point => {
  const valid = [pointer.x, pointer.y, rect.left, rect.top, depth].every(Number.isFinite) && rect.width > 0 && rect.height > 0;
  if (!valid) return { x: 0, y: 0 };
  return {
    x: round2(axis(pointer.x, rect.left, rect.width) * depth),
    y: round2(axis(pointer.y, rect.top, rect.height) * depth),
  };
};
