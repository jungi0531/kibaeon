/**
 * 키캡 캐릭터 눈·깜빡임 계산 (순수 함수). 그리기는 components/character/living-character.tsx 가 맡는다.
 * 좌표는 캐릭터 이미지 상자의 % (1024px 정사각 PNG 기준).
 */
import type { CharacterId } from "@/lib/characters";

export interface EyeSpec {
  /** 눈 흰자 중심 */
  cx: number;
  cy: number;
  /** 흰자 반지름 */
  r: number;
  /** 평소 눈동자 중심(그림에서 살짝 안쪽을 본다) */
  px: number;
  py: number;
  /** 눈동자 반지름 */
  pr: number;
}

export interface CharacterEyes {
  left: EyeSpec;
  right: EyeSpec;
  /** 눈꺼풀·덧그림에 쓰는 키캡 몸통 색 */
  lid: string;
  /** 눈꺼풀 아래 선 색 */
  ink: string;
}

/** 세 캐릭터 모두 눈 위치가 거의 같다(PNG 를 재서 구함) */
const eye = (cx: number, px: number): EyeSpec => ({ cx, cy: 31.85, r: 7.55, px, py: 32.73, pr: 3.1 });

export const CHARACTER_EYES: Record<CharacterId, CharacterEyes> = {
  mieum: { left: eye(41.55, 42.24), right: eye(58.65, 56.98), lid: "#ded0a6", ink: "#2b2622" },
  ieung: { left: eye(41.55, 42.19), right: eye(58.65, 56.98), lid: "#d9cda1", ink: "#2b2622" },
  siot: { left: eye(41.55, 41.65), right: eye(58.65, 57.76), lid: "#d8cda0", ink: "#2b2622" },
};

export interface Vec {
  x: number;
  y: number;
}

/** 눈동자가 중심에서 움직일 수 있는 최대 거리(흰자 반지름 대비) */
export const PUPIL_RANGE = 0.42;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * 커서 위치 → 눈동자 이동량(% 단위). 캐릭터 중심에서 커서까지의 방향으로 보고,
 * 가까우면 덜 움직인다. 결과는 항상 반지름 PUPIL_RANGE 원 안.
 */
export const lookOffset = (cursor: Vec, face: Vec, reach = 420): Vec => {
  const dx = cursor.x - face.x;
  const dy = cursor.y - face.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return { x: 0, y: 0 };
  const strength = Math.min(1, dist / reach);
  const max = 7.55 * PUPIL_RANGE;
  return { x: (dx / dist) * max * strength, y: (dy / dist) * max * strength };
};

/** 눈동자 이동량을 허용 원 안으로 자른다 */
export const clampPupil = (v: Vec, max = 7.55 * PUPIL_RANGE): Vec => {
  const d = Math.hypot(v.x, v.y);
  if (d <= max || d === 0) return v;
  return { x: (v.x / d) * max, y: (v.y / d) * max };
};

/** 프레임 간격에 상관없이 같은 속도로 목표에 다가가는 보간(부드러움) */
export const approach = (current: number, target: number, dtMs: number, tauMs = 90): number => {
  const k = 1 - Math.exp(-Math.max(0, dtMs) / tauMs);
  return current + (target - current) * k;
};

export const BLINK_MIN_MS = 2500;
export const BLINK_MAX_MS = 6000;
export const BLINK_CLOSE_MS = 120;
/** 가끔 두 번 깜빡일 확률 */
export const DOUBLE_BLINK_CHANCE = 0.22;

/** 다음 깜빡임까지 기다리는 시간 */
export const nextBlinkDelay = (rand: number): number =>
  BLINK_MIN_MS + clamp(rand, 0, 1) * (BLINK_MAX_MS - BLINK_MIN_MS);

export const isDoubleBlink = (rand: number): boolean => rand < DOUBLE_BLINK_CHANCE;

/**
 * 깜빡임 진행: 시작 후 흐른 시간 → 눈꺼풀이 내려온 정도 0~1.
 * 한 번: 0→close→0 (120ms). 두 번: 같은 동작을 60ms 쉬고 한 번 더.
 */
export const blinkAmount = (elapsedMs: number, double: boolean): number => {
  const single = (t: number): number => {
    if (t <= 0 || t >= BLINK_CLOSE_MS) return 0;
    const half = BLINK_CLOSE_MS / 2;
    return t < half ? t / half : 1 - (t - half) / half;
  };
  if (!double) return single(elapsedMs);
  const gap = 60;
  if (elapsedMs < BLINK_CLOSE_MS) return single(elapsedMs);
  return single(elapsedMs - BLINK_CLOSE_MS - gap);
};

export const blinkDuration = (double: boolean): number => (double ? BLINK_CLOSE_MS * 2 + 60 : BLINK_CLOSE_MS);

/** 가만히 있을 때 두리번거리기: 시간(ms)과 단계 번호로 다음 시선 목표를 고른다 */
export const idleGaze = (rand1: number, rand2: number): Vec => {
  const angle = clamp(rand1, 0, 1) * Math.PI * 2;
  const mag = 7.55 * PUPIL_RANGE * (0.35 + clamp(rand2, 0, 1) * 0.6);
  return { x: Math.cos(angle) * mag, y: Math.sin(angle) * mag * 0.7 };
};
