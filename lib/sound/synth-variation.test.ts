import { describe, expect, it } from "vitest";
import { SYNTH_PRESETS } from "./synth-presets";
import { varyVoice, voiceOf } from "./synth-variation";

const pebble = SYNTH_PRESETS.pebble;
const water = SYNTH_PRESETS.water;

/** 정해진 값을 차례로 돌려주는 난수 */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("voiceOf (변주 없는 기준 보이스)", () => {
  it("프리셋 수치를 그대로 옮긴다", () => {
    const v = voiceOf(pebble);
    expect(v.masterGain).toBe(pebble.masterGain);
    expect(v.masterLowpassHz).toBe(pebble.masterLowpassHz);
    expect(v.tones).toEqual(pebble.tones);
    expect(v.noises).toEqual(pebble.noises);
    expect(v.durationSec).toBe(pebble.durationSec);
  });
});

describe("varyVoice (머신건 효과 방지 미세 변주)", () => {
  it("난수 0.5 면 기준값 그대로(음계 변주가 없는 팩)", () => {
    expect(varyVoice(pebble, () => 0.5)).toEqual(voiceOf(pebble));
  });

  it("난수 최소·최대에서 피치는 ±pitch, 컷오프는 ±8%, 게인은 ±5% 안", () => {
    for (const r of [0, 0.9999]) {
      const v = varyVoice(pebble, () => r);
      const pitch = v.tones[0].startHz / pebble.tones[0].startHz;
      expect(Math.abs(pitch - 1)).toBeLessThanOrEqual(pebble.variation.pitch + 1e-9);
      expect(Math.abs(pitch - 1)).toBeGreaterThan(pebble.variation.pitch * 0.9);
      const cutoff = v.masterLowpassHz / pebble.masterLowpassHz;
      expect(Math.abs(cutoff - 1)).toBeLessThanOrEqual(0.08 + 1e-9);
      expect(Math.abs(v.masterGain / pebble.masterGain - 1)).toBeLessThanOrEqual(0.05 + 1e-9);
    }
  });

  it("한 번의 타건 안에서는 모든 음 레이어가 같은 비율로 움직여 음색이 유지된다", () => {
    const v = varyVoice(pebble, seq(0.9, 0.2, 0.7));
    const ratios = v.tones.flatMap((t, i) => [t.startHz / pebble.tones[i].startHz, t.endHz / pebble.tones[i].endHz]);
    for (const r of ratios) expect(r).toBeCloseTo(ratios[0], 9);
    const cutoffs = [
      v.masterLowpassHz / pebble.masterLowpassHz,
      ...v.noises.map((n, i) => n.hz / pebble.noises[i].hz),
      ...v.tones.flatMap((t, i) => (t.lowpassHz && pebble.tones[i].lowpassHz ? [t.lowpassHz / pebble.tones[i].lowpassHz] : [])),
    ];
    for (const c of cutoffs) expect(c).toBeCloseTo(cutoffs[0], 9);
  });

  it("피치·컷오프·게인은 서로 다른 난수를 쓴다", () => {
    const v = varyVoice(pebble, seq(1 - 1e-9, 0, 0.5));
    expect(v.tones[0].startHz).toBeGreaterThan(pebble.tones[0].startHz);
    expect(v.masterLowpassHz).toBeLessThan(pebble.masterLowpassHz);
    expect(v.masterGain).toBeCloseTo(pebble.masterGain, 9);
  });

  it("연달아 치면 매번 조금씩 다르다", () => {
    let s = 1;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const pitches = new Set(Array.from({ length: 8 }, () => varyVoice(pebble, rand).tones[0].startHz.toFixed(3)));
    expect(pitches.size).toBeGreaterThan(6);
  });

  it("물방울은 음계 단계 중 하나를 골라 맑은 리듬감을 준다", () => {
    const scale = water.variation.scale ?? [];
    const chosen = scale.map((_, i) => {
      // 첫 난수가 음계 칸을 고르고, 나머지는 기준(0.5)
      const v = varyVoice(water, seq((i + 0.5) / scale.length, 0.5, 0.5, 0.5));
      return v.tones[0].startHz / water.tones[0].startHz;
    });
    expect(chosen.map((c) => c.toFixed(4))).toEqual(scale.map((s) => s.toFixed(4)));
    // 미세 변주: 한 단계는 반음 안팎
    for (const s of scale) expect(Math.abs(Math.log2(s) * 12)).toBeLessThanOrEqual(2.01);
  });

  it("프리셋을 바꾸지 않는다", () => {
    const before = JSON.stringify(pebble);
    varyVoice(pebble, () => 0.99);
    expect(JSON.stringify(pebble)).toBe(before);
  });

  it("난수가 범위를 벗어나도(1, 음수, NaN) 범위 안으로 자른다", () => {
    for (const r of [1, -0.5, Number.NaN]) {
      const v = varyVoice(pebble, () => r);
      expect(Number.isFinite(v.masterGain)).toBe(true);
      expect(Math.abs(v.masterGain / pebble.masterGain - 1)).toBeLessThanOrEqual(0.05 + 1e-9);
    }
  });
});
