/**
 * 부위 기준점(원화 1024px 좌표계). 각 부위는 이 점을 중심으로 돈다.
 * Motion 은 SVG 에서 transform-box: fill-box(부위 자신의 상자) 기준으로 돌리므로,
 * 각 움직이는 그룹에 기준점을 가운데로 하는 투명 상자(PivotBox)를 넣어 상자 가운데 = 기준점이 되게 한다.
 */
export const PIVOT = {
  /** 몸 전체: 발바닥 가운데 */
  feet: { x: 508.5, y: 856 },
  /** 숨쉬기·눌림: 몸통 아래 가운데 */
  bodyBottom: { x: 508.5, y: 764 },
  /** 왼쪽 어깨(오른쪽은 좌우 반전) */
  shoulder: { x: 276, y: 612 },
  /** 타이핑 팔의 어깨 */
  typingShoulder: { x: 300, y: 560 },
  /** 왼쪽 엉덩이 */
  hip: { x: 441, y: 760 },
  eyes: { x: 499, y: 345 },
  leftEye: { x: 452, y: 345 },
  rightEye: { x: 546, y: 345 },
  mouth: { x: 505, y: 518 },
  tear: { x: 590, y: 398 },
} as const;

/** 왼쪽 그림을 몸 가운데 기준으로 좌우 반전 */
export const MIRROR = `matrix(-1 0 0 1 ${PIVOT.feet.x * 2} 0)`;

export const VIEWBOX = { x: 80, y: 120, width: 857, height: 770 } as const;
