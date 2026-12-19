import { describe, expect, it } from "vitest";
import { SAMPLE_VARIATION, pickSampleIndex, sampleUrls, sampleVariation } from "./sample-variation";

const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("pickSampleIndex: 직전 샘플을 피하는 변주 선택", () => {
  it("직전 인덱스가 없으면 난수로 0..n-1 중 하나", () => {
    expect(pickSampleIndex(4, null, () => 0)).toBe(0);
    expect(pickSampleIndex(4, null, () => 0.99)).toBe(3);
    expect(pickSampleIndex(4, null, () => 0.5)).toBe(2);
  });

  it("직전 인덱스는 절대 다시 고르지 않는다(머신건 효과 방지)", () => {
    for (let last = 0; last < 4; last++) {
      for (const r of [0, 0.1, 0.33, 0.5, 0.66, 0.9, 0.999]) {
        const next = pickSampleIndex(4, last, () => r);
        expect(next).not.toBe(last);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(4);
      }
    }
  });

  it("남은 후보를 고르게 쓴다", () => {
    const picked = new Set([0, 0.34, 0.67].map((r) => pickSampleIndex(4, 1, () => r)));
    expect(picked).toEqual(new Set([0, 2, 3]));
  });

  it("연달아 고르면 같은 인덱스가 두 번 이어지지 않는다", () => {
    const random = seq(0.2, 0.8, 0.5, 0.1, 0.95, 0.4);
    let last: number | null = null;
    for (let i = 0; i < 50; i++) {
      const next = pickSampleIndex(4, last, random);
      expect(next).not.toBe(last);
      last = next;
    }
  });

  it("샘플이 1개면 언제나 0, 0개 이하·NaN 이면 -1", () => {
    expect(pickSampleIndex(1, 0, () => 0.7)).toBe(0);
    expect(pickSampleIndex(0, null, () => 0.7)).toBe(-1);
    expect(pickSampleIndex(-2, null, () => 0.7)).toBe(-1);
    expect(pickSampleIndex(Number.NaN, null, () => 0.7)).toBe(-1);
  });

  it("범위 밖 직전 인덱스·이상한 난수도 안전하게 처리한다", () => {
    expect(pickSampleIndex(4, 9, () => 0)).toBe(0);
    expect(pickSampleIndex(4, null, () => 1)).toBe(3);
    expect(pickSampleIndex(4, null, () => Number.NaN)).toBeGreaterThanOrEqual(0);
    expect(pickSampleIndex(4, 0, () => -5)).not.toBe(0);
  });
});

describe("sampleVariation: 미세 피치·게인 변주", () => {
  it("피치(playbackRate)는 1 ± pitch 범위", () => {
    expect(sampleVariation(seq(0, 0)).rate).toBeCloseTo(1 - SAMPLE_VARIATION.pitch);
    expect(sampleVariation(seq(1, 0)).rate).toBeCloseTo(1 + SAMPLE_VARIATION.pitch);
    expect(sampleVariation(seq(0.5, 0)).rate).toBeCloseTo(1);
  });

  it("게인은 (1 - gain) ~ 1 범위: 원래보다 커지지 않아 클리핑 여유를 지킨다", () => {
    expect(sampleVariation(seq(0.5, 0)).gain).toBeCloseTo(1 - SAMPLE_VARIATION.gain);
    expect(sampleVariation(seq(0.5, 1)).gain).toBeCloseTo(1);
    for (const r of [0, 0.3, 0.7, 1]) expect(sampleVariation(seq(0.5, r)).gain).toBeLessThanOrEqual(1);
  });

  it("변주 폭은 미세하다(음색이 바뀌지 않게)", () => {
    expect(SAMPLE_VARIATION.pitch).toBeGreaterThan(0);
    expect(SAMPLE_VARIATION.pitch).toBeLessThanOrEqual(0.05);
    expect(SAMPLE_VARIATION.gain).toBeGreaterThan(0);
    expect(SAMPLE_VARIATION.gain).toBeLessThanOrEqual(0.15);
  });

  it("NaN·범위 밖 난수는 잘라서 쓴다", () => {
    const v = sampleVariation(seq(Number.NaN, 7));
    expect(v.rate).toBeCloseTo(1);
    expect(v.gain).toBeCloseTo(1);
  });
});

describe("sampleUrls", () => {
  it("팩 폴더의 01~NN.wav 경로", () => {
    expect(sampleUrls("pencil", 4)).toEqual([
      "/sounds/pencil/01.wav",
      "/sounds/pencil/02.wav",
      "/sounds/pencil/03.wav",
      "/sounds/pencil/04.wav",
    ]);
  });
  it("개수가 0 이하면 빈 목록", () => {
    expect(sampleUrls("wood", 0)).toEqual([]);
  });
});
