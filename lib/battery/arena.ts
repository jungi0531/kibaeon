/**
 * 아레나(게임 무대) 좌표(순수). 위치는 무대 가로·세로 비율의 정규화 좌표 0..100 이고,
 * 화면에서는 ResizeObserver 로 잰 컨테이너 크기를 곱해 픽셀 translate3d 로만 움직인다(top/left/width 애니메이션 금지).
 *
 * - 내 캐릭터는 언제나 하단 가운데 (50, 84). 상대는 위쪽 가로줄(모바일 y 27, 데스크톱 y 18)에 입장 순서대로 균등 배치.
 *   모바일은 상대 이름·공격 단어를 캐릭터 위에 올리므로 줄을 더 내린다.
 * - 공용 바닥 배터리 2개는 가운데 (33, 57) / (67, 57) — 데스크톱은 y 52.
 * - 입력 중에는 목표까지 거리의 APPROACH_CAP(68%)까지만 다가가고, 제출하면 임팩트 지점(IMPACT_T)까지 돌진한다.
 */
import type { IntentTarget } from "./intent";

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type ArenaViewport = "mobile" | "desktop";

export interface ArenaLayout {
  me: Point;
  opponents: Point[];
  slots: [Point, Point];
  /** 캐릭터 크기(px) */
  actorSize: number;
}

export const APPROACH_CAP = 0.68;
/** 돌진이 멈추는 지점(집 → 목표 비율). 공격은 상대와 몸이 닿는 정도에서 멈춘다 */
export const IMPACT_T = { floor: 1, attack: 0.84 } as const;

const OPPONENT_ROW_Y: Record<ArenaViewport, number> = { mobile: 27, desktop: 18 };
const SLOT_Y: Record<ArenaViewport, number> = { mobile: 57, desktop: 52 };
const SLOT_X = [33, 67] as const;
const ROWS: Readonly<Record<number, readonly number[]>> = {
  0: [],
  1: [50],
  2: [30, 70],
  3: [18, 50, 82],
  4: [14, 38, 62, 86],
};
const ME: Point = { x: 50, y: 84 };
const ACTOR_SIZE: Record<ArenaViewport, number> = { mobile: 40, desktop: 80 };

export const arenaLayout = (opponentCount: number, viewport: ArenaViewport): ArenaLayout => {
  const n = Math.min(4, Math.max(0, Math.floor(opponentCount)));
  return {
    me: { ...ME },
    opponents: ROWS[n].map((x) => ({ x, y: OPPONENT_ROW_Y[viewport] })),
    slots: [
      { x: SLOT_X[0], y: SLOT_Y[viewport] },
      { x: SLOT_X[1], y: SLOT_Y[viewport] },
    ],
    actorSize: ACTOR_SIZE[viewport],
  };
};

/** 입력 중 진행률(0..1) → 집에서 목표까지 갈 비율(0..0.68) */
export const approachT = (progress: number): number => (Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) * APPROACH_CAP : 0);

export const lerpPoint = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export const toPixels = (p: Point, size: Size): Point => ({ x: (p.x / 100) * size.width, y: (p.y / 100) * size.height });

/** 목표가 왼쪽이면 -1(왼쪽을 본다), 아니면 1 */
export const facingOf = (from: Point, to: Point): 1 | -1 => (to.x < from.x ? -1 : 1);

/** 맞은 쪽(victim)이 공격자(from) 반대 방향으로 밀리는 픽셀 벡터 */
export const knockbackPx = (victim: Point, from: Point, size: Size, distance: number): Point => {
  const v = toPixels(victim, size);
  const f = toPixels(from, size);
  const dx = v.x - f.x;
  const dy = v.y - f.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 0 };
  return { x: (dx / len) * distance, y: (dy / len) * distance };
};

/** 화면 좌석 배치: 나(관전이면 null)와 상대들(좌석 순서) */
export interface SeatMap {
  me: string | null;
  opponents: readonly string[];
}

/** 집 좌표: 나 / 상대 좌석. 모르는 사람이면 null */
export const seatPoint = (layout: ArenaLayout, seats: SeatMap, playerId: string): Point | null => {
  if (seats.me !== null && playerId === seats.me) return layout.me;
  const i = seats.opponents.indexOf(playerId);
  return i >= 0 && i < layout.opponents.length ? layout.opponents[i] : null;
};

/** intent 목표의 좌표(상대 좌석·내 좌석·바닥 슬롯) */
export const pointOfTarget = (layout: ArenaLayout, seats: SeatMap, target: IntentTarget | null): Point | null => {
  if (target === null) return null;
  if (target.kind === "floor") return layout.slots[target.slotId];
  return seatPoint(layout, seats, target.targetId);
};

/** 무대 가로가 이 이상이면 데스크톱 배치(큰 캐릭터) */
export const DESKTOP_ARENA_MIN_WIDTH = 640;

export const viewportFor = (arenaWidth: number): ArenaViewport => (arenaWidth >= DESKTOP_ARENA_MIN_WIDTH ? "desktop" : "mobile");

/** ResizeObserver 로 잰 크기가 쓸 만한지(가로·세로 모두 유한한 양수). 숨김 탭·display:none 의 0×0 측정은 무시한다 */
export const isMeasuredSize = ({ width, height }: Size): boolean => Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
