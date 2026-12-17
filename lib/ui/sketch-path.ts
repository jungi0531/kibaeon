/**
 * 손그림 테두리 경로. 둥근 사각형 둘레를 따라 점을 찍고, 주기가 긴 사인파 몇 개를 섞어
 * 수직 방향으로 살짝 흔든 뒤 Catmull-Rom → 3차 베지어로 이어 부드러운 연필 선을 만든다.
 * seed 가 같으면 항상 같은 경로라 렌더마다 모양이 바뀌지 않는다.
 */

type Point = readonly [number, number];

interface Wave {
  /** 한 번 출렁이는 길이(px) */
  length: number;
  amplitude: number;
  phase: number;
}

export interface SketchRectOptions {
  /** 테두리 바깥 여유(px). SVG 를 이만큼 밖으로 넓혀 흔들린 선이 잘리지 않게 한다 */
  margin?: number;
  radius?: number;
  /** 흔들림 최대 폭(px) */
  amplitude?: number;
  /** 두 번째 선처럼 살짝 안으로 들일 거리(px) */
  inset?: number;
}

/** 패널 테두리 기본 흔들림 폭(px). 만화처럼 보이지 않게 연필 자국 정도로 은은하게 */
export const SKETCH_AMPLITUDE = 0.8;
/** 가로줄 흔들림 폭(px) */
export const SKETCH_RULE_AMPLITUDE = 0.6;

/** seed → [0,1) 난수 생성기 (mulberry32) */
const rng = (seed: number): (() => number) => {
  let a = (Math.floor(seed * 2654435761) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const wavesFor = (seed: number, amplitude: number): Wave[] => {
  const rand = rng(seed);
  const specs: ReadonlyArray<readonly [number, number]> = [
    [190, 0.5],
    [100, 0.32],
    [52, 0.18],
  ];
  const total = specs.reduce((s, [, w]) => s + w, 0);
  return specs.map(([length, weight]) => ({
    length: length * (0.85 + rand() * 0.3),
    amplitude: (amplitude * weight) / total,
    phase: rand() * Math.PI * 2,
  }));
};

const wobble = (s: number, waves: readonly Wave[]): number =>
  waves.reduce((sum, w) => sum + w.amplitude * Math.sin((s / w.length) * Math.PI * 2 + w.phase), 0);

const fmt = (n: number): string => String(Math.round(n * 100) / 100);

/** 닫힌 점 목록 → 부드러운 3차 베지어 경로 */
const smoothClosed = (pts: readonly Point[]): string => {
  const n = pts.length;
  if (n < 3) return "";
  let d = "M" + fmt(pts[0][0]) + " " + fmt(pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += "C" + fmt(c1[0]) + " " + fmt(c1[1]) + " " + fmt(c2[0]) + " " + fmt(c2[1]) + " " + fmt(p2[0]) + " " + fmt(p2[1]);
  }
  return d + "Z";
};

const STEP = 7;

/** 둥근 사각형 둘레를 시계 방향으로 도는 점과 바깥 방향 법선. (0,0)~(w,h) 기준 */
const roundedRectSamples = (w: number, h: number, r: number): Array<{ p: Point; n: Point }> => {
  const out: Array<{ p: Point; n: Point }> = [];
  const line = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number) => {
    const len = Math.hypot(bx - ax, by - ay);
    const count = Math.max(1, Math.round(len / STEP));
    for (let i = 0; i < count; i++) {
      const t = i / count;
      out.push({ p: [ax + (bx - ax) * t, ay + (by - ay) * t], n: [nx, ny] });
    }
  };
  const arc = (cx: number, cy: number, from: number, to: number) => {
    const len = Math.abs(to - from) * r;
    const count = Math.max(2, Math.round(len / (STEP / 2)));
    for (let i = 0; i < count; i++) {
      const a = from + ((to - from) * i) / count;
      out.push({ p: [cx + r * Math.cos(a), cy + r * Math.sin(a)], n: [Math.cos(a), Math.sin(a)] });
    }
  };
  const H = Math.PI / 2;
  line(r, 0, w - r, 0, 0, -1);
  arc(w - r, r, -H, 0);
  line(w, r, w, h - r, 1, 0);
  arc(w - r, h - r, 0, H);
  line(w - r, h, r, h, 0, 1);
  arc(r, h - r, H, Math.PI);
  line(0, h - r, 0, r, -1, 0);
  arc(r, r, Math.PI, Math.PI + H);
  return out;
};

/**
 * width×height 패널의 손그림 테두리 경로. SVG 좌표계는 패널보다 사방 margin 만큼 크다.
 */
export const sketchRectPath = (width: number, height: number, seed: number, options: SketchRectOptions = {}): string => {
  if (!(width > 0) || !(height > 0)) return "";
  const margin = options.margin ?? 6;
  const inset = options.inset ?? 0;
  const amplitude = options.amplitude ?? SKETCH_AMPLITUDE;
  const offset = margin + inset;
  const w = width - inset * 2;
  const h = height - inset * 2;
  if (!(w > 1) || !(h > 1)) return "";
  const radius = Math.max(0.5, Math.min(options.radius ?? 10, w / 2 - 0.25, h / 2 - 0.25));
  const samples = roundedRectSamples(w, h, radius);
  const waves = wavesFor(seed, amplitude);
  let s = 0;
  const pts: Point[] = samples.map((cur, i) => {
    if (i > 0) s += Math.hypot(cur.p[0] - samples[i - 1].p[0], cur.p[1] - samples[i - 1].p[1]);
    const off = wobble(s, waves);
    return [cur.p[0] + offset + cur.n[0] * off, cur.p[1] + offset + cur.n[1] * off];
  });
  return smoothClosed(pts);
};

/** 가로 구분선의 손그림 경로. 높이 margin*2 의 가운데를 따라 흔들린다 */
export const sketchRulePath = (width: number, seed: number, margin = 4): string => {
  if (!(width > 0)) return "";
  const waves = wavesFor(seed, SKETCH_RULE_AMPLITUDE);
  const count = Math.max(2, Math.round(width / STEP));
  const pts: Point[] = [];
  for (let i = 0; i <= count; i++) {
    const x = (width * i) / count;
    pts.push([x, margin + wobble(x, waves)]);
  }
  let d = "M" + fmt(pts[0][0]) + " " + fmt(pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += "C" + fmt(c1[0]) + " " + fmt(c1[1]) + " " + fmt(c2[0]) + " " + fmt(c2[1]) + " " + fmt(p2[0]) + " " + fmt(p2[1]);
  }
  return d;
};
