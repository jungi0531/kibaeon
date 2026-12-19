/**
 * 다중 원샷 샘플 팩의 순수 선택·변주 로직.
 * - pickSampleIndex: 직전에 낸 샘플을 피해서 고른다(같은 녹음이 연달아 나는 "머신건 효과" 방지).
 * - sampleVariation: 매 타건 미세 피치(playbackRate)·게인 변주. 게인은 1 을 넘지 않는다.
 */

export const SAMPLE_VARIATION = {
  /** playbackRate 1 ± pitch (약 ±0.5 반음) */
  pitch: 0.03,
  /** 게인 (1 - gain) ~ 1 */
  gain: 0.12,
} as const;

/** 0~1 로 자른다(NaN 은 가운데) */
const unit = (r: number): number => (Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0.5);

/** 0..n-1 중 하나. 1 일 때도 n-1 을 넘지 않는다 */
const slot = (n: number, r: number): number => Math.min(n - 1, Math.floor(unit(r) * n));

/** 샘플 count 개 중 하나를 고른다. 직전 인덱스(last)는 피한다. 고를 수 없으면 -1 */
export const pickSampleIndex = (count: number, last: number | null, random: () => number): number => {
  if (!Number.isFinite(count) || count < 1) return -1;
  const n = Math.floor(count);
  if (n === 1) return 0;
  const avoid = last !== null && last >= 0 && last < n ? last : null;
  if (avoid === null) return slot(n, random());
  const i = slot(n - 1, random());
  return i >= avoid ? i + 1 : i;
};

export interface SampleVariation {
  rate: number;
  gain: number;
}

/** 난수 순서: 피치 → 게인 */
export const sampleVariation = (random: () => number): SampleVariation => {
  const rate = 1 + (2 * unit(random()) - 1) * SAMPLE_VARIATION.pitch;
  const gain = 1 - (1 - unit(random())) * SAMPLE_VARIATION.gain;
  return { rate, gain };
};

/** /sounds/<id>/01.wav … 경로 */
export const sampleUrls = (id: string, count: number): string[] =>
  Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => `/sounds/${id}/${String(i + 1).padStart(2, "0")}.wav`);
