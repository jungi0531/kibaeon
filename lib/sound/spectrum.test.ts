import { describe, expect, it } from "vitest";
import { bandEnergyRatio, peakOf, rmsDb, rmsOf, toDb } from "./spectrum";

const SR = 48_000;
const sine = (hz: number, sec: number, amp = 1) =>
  Float32Array.from({ length: Math.round(SR * sec) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));

describe("측정 도구(오프라인 스펙트럼 검증용)", () => {
  it("피크는 절댓값 최댓값", () => {
    expect(peakOf(Float32Array.from([0.1, -0.7, 0.3]))).toBeCloseTo(0.7, 6);
    expect(peakOf(new Float32Array(0))).toBe(0);
  });

  it("사인파 RMS 는 진폭/√2, dB 로 약 -3.01", () => {
    const s = sine(1000, 0.1);
    expect(rmsOf(s)).toBeCloseTo(Math.SQRT1_2, 2);
    expect(rmsDb(s)).toBeCloseTo(-3.01, 1);
  });

  it("RMS 를 더 긴 창으로 환산하면 그만큼 작아진다(0 으로 채운 것과 같다)", () => {
    const s = sine(1000, 0.1);
    expect(rmsDb(s, 0.3 * SR)).toBeCloseTo(-3.01 + 10 * Math.log10(0.1 / 0.3), 1);
  });

  it("빈 입력·무음은 -Infinity dB", () => {
    expect(rmsDb(new Float32Array(0))).toBe(-Infinity);
    expect(toDb(0)).toBe(-Infinity);
  });

  it("대역 에너지 비율: 3kHz 사인은 2.5~5kHz 에 거의 전부, 500Hz 사인은 거의 0", () => {
    expect(bandEnergyRatio(sine(3000, 0.08), SR, 2500, 5000)).toBeGreaterThan(0.95);
    expect(bandEnergyRatio(sine(500, 0.08), SR, 2500, 5000)).toBeLessThan(0.01);
  });

  it("두 사인을 같은 크기로 섞으면 비율은 약 절반", () => {
    const a = sine(500, 0.08);
    const b = sine(3500, 0.08);
    const mix = a.map((v, i) => v + b[i]);
    expect(bandEnergyRatio(mix, SR, 2500, 5000)).toBeCloseTo(0.5, 1);
  });

  it("무음의 대역 비율은 0", () => {
    expect(bandEnergyRatio(new Float32Array(100), SR, 2500, 5000)).toBe(0);
  });
});
