/**
 * 모바일 플레이 영역 계산(순수). iOS 는 가상 키보드가 열려도 innerHeight·dvh 가 아니라 visualViewport 만 줄어든다.
 * 그래서 플레이 중에는 position: fixed 상자를 visualViewport 의 offsetTop·height 에 맞춘다.
 * 약 400px 안에 HUD(32) + 무대(270~300) + 입력창(48)을 넣는다.
 */
export const WALL_LAYOUT = {
  hud: 32,
  input: 48,
  /** 위아래 여백·줄 간격 합 */
  gaps: 24,
  minStage: 200,
  maxStage: 520,
} as const;

export const playAreaStyle = (box: { height: number; offsetTop: number } | null): { top: number; height: number } | null => {
  if (!box || !Number.isFinite(box.height) || box.height <= 0 || !Number.isFinite(box.offsetTop)) return null;
  return { top: Math.max(0, Math.round(box.offsetTop)), height: Math.round(box.height) };
};

export const stageHeightFor = (areaHeight: number): number =>
  Math.min(WALL_LAYOUT.maxStage, Math.max(WALL_LAYOUT.minStage, Math.round(areaHeight - WALL_LAYOUT.hud - WALL_LAYOUT.input - WALL_LAYOUT.gaps)));
