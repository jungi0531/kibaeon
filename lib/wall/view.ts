/** 벽 뚫기 화면 계산(순수): 원근·임박·기울기·파티클 궤적·문구 */
import { createRng } from "./rng";
import type { TimingKind } from "./engine";

export const IMMINENT_AT = 0.75;
/** 임박 똑딱을 내는 진행도 지점(최대 2번) */
export const IMMINENT_TICKS = [0.75, 0.88] as const;
export const PARTICLE_POOL_SIZE = 10;

const clamp01 = (p: number) => Math.min(1, Math.max(0, Number.isFinite(p) ? p : 0));

export interface Perspective {
  /** 벽 크기 배율(1 = 바로 앞) */
  scale: number;
  /** 무대 높이 대비 세로 위치(0 = 소실점 근처, 1 = 캐릭터 앞) */
  y: number;
  opacity: number;
}

/**
 * 의사 원근: 크기는 진행도의 제곱으로(가까울수록 빨리 커짐), 처음에도 글자를 읽을 수 있게 0.62 부터.
 * 동작 줄이기면 크기는 그대로 두고 위치만 옮긴다.
 */
export const perspectiveFor = (progress: number, reduced: boolean): Perspective => {
  const p = clamp01(progress);
  const y = p ** 1.4;
  const opacity = Math.min(1, 0.35 + p * 6);
  return reduced ? { scale: 1, y, opacity: 1 } : { scale: 0.62 + 0.38 * p * p, y, opacity };
};

/** 벽 DOM 에 줄 transform(translate3d + scale 만). travel 은 세로 이동 거리(px) */
export const wallTransform = ({ scale, y }: Perspective, travel: number): string =>
  `translate3d(-50%, ${Math.round(y * travel * 10) / 10}px, 0) scale(${Math.round(scale * 1000) / 1000})`;

export const isImminent = (progress: number): boolean => progress >= IMMINENT_AT;

/** prev → next 사이에 넘은 똑딱 지점 수 */
export const imminentTicksCrossed = (prev: number, next: number): number =>
  next <= prev ? 0 : IMMINENT_TICKS.filter((t) => prev < t && t <= next).length;

/** 캐릭터가 기울 방향: 조준한 문이 가운데보다 왼쪽이면 -1, 오른쪽이면 1 */
export const leanDirection = (aimedIndex: number | null, doorCount: number): -1 | 0 | 1 => {
  if (aimedIndex === null || doorCount <= 1) return 0;
  const offset = aimedIndex - (doorCount - 1) / 2;
  return offset < 0 ? -1 : offset > 0 ? 1 : 0;
};

export interface ParticleVector {
  dx: number;
  dy: number;
  rotate: number;
  kind: "paper" | "dust";
}

/** 고정 풀 10개의 흩어질 궤적. 같은 씨앗(벽 번호)이면 같다 */
export const particleVectors = (seed: number): ParticleVector[] => {
  const rng = createRng(seed * 7919 + 13);
  return Array.from({ length: PARTICLE_POOL_SIZE }, (_, i) => {
    const angle = Math.PI * (0.08 + 0.84 * ((i + rng()) / PARTICLE_POOL_SIZE));
    const distance = 60 + rng() * 90;
    return {
      dx: Math.round(Math.cos(angle) * distance),
      dy: -Math.round(Math.sin(angle) * distance + 10),
      rotate: Math.round((rng() - 0.5) * 360),
      kind: i % 3 === 0 ? "dust" : "paper",
    };
  });
};

export const timingLabel = (kind: TimingKind | null): string => (kind === "fast" ? "쾌속" : kind === "close" ? "아슬아슬" : "");
