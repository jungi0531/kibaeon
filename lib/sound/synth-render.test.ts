import { describe, expect, it } from "vitest";
import { biquadCoefficients, envelopeAt, renderVoice } from "./synth-render";
import { SILENCE, type SynthVoice } from "./synth-presets";
import { bandEnergyRatio, peakOf, rmsOf } from "./spectrum";

const SR = 48_000;

const toneVoice = (over: Partial<SynthVoice["tones"][number]> = {}, lowpass = 20_000): SynthVoice => ({
  durationSec: 0.1,
  masterGain: 1,
  masterLowpassHz: lowpass,
  tones: [{ startHz: 440, endHz: 440, sweepSec: 0.01, attackSec: 0.005, decaySec: 0.09, level: 1, ...over }],
  noises: [],
});

const noiseVoice = (filter: "lowpass" | "bandpass", hz: number, q?: number): SynthVoice => ({
  durationSec: 0.1,
  masterGain: 1,
  masterLowpassHz: 20_000,
  tones: [],
  noises: [{ filter, hz, q, attackSec: 0.001, decaySec: 0.09, level: 1 }],
});

describe("renderVoice (Web Audio 그래프를 흉내 낸 오프라인 렌더러)", () => {
  it("길이는 durationSec + 꼬리 여유", () => {
    const out = renderVoice(toneVoice(), { sampleRate: SR });
    expect(out.length).toBe(Math.round((0.1 + 0.02) * SR));
  });

  it("엔벨로프: 0 근처에서 시작해 어택 끝에 최고점, 감쇠 끝에서 거의 0", () => {
    const out = renderVoice(toneVoice(), { sampleRate: SR });
    expect(Math.abs(out[0])).toBeLessThan(0.001);
    expect(peakOf(out.subarray(0, Math.round(0.012 * SR)))).toBeGreaterThan(0.6);
    expect(peakOf(out.subarray(Math.round(0.092 * SR)))).toBeLessThan(0.001);
  });

  it("볼륨과 마스터 게인에 비례한다", () => {
    const a = peakOf(renderVoice(toneVoice(), { sampleRate: SR, volume: 0.5 }));
    const b = peakOf(renderVoice(toneVoice(), { sampleRate: SR, volume: 1 }));
    expect(a).toBeCloseTo(b / 2, 3);
  });

  it("피치 스윕: 내려가는 스윕은 앞부분이 뒷부분보다 영점 교차가 잦다", () => {
    const out = renderVoice(toneVoice({ startHz: 2000, endHz: 200, sweepSec: 0.05, decaySec: 0.099 }), { sampleRate: SR });
    const crossings = (from: number, to: number) => {
      let n = 0;
      for (let i = Math.round(from * SR) + 1; i < Math.round(to * SR); i++) if (out[i - 1] < 0 !== out[i] < 0) n++;
      return n;
    };
    expect(crossings(0.002, 0.012)).toBeGreaterThan(crossings(0.06, 0.07) * 3);
  });

  it("마스터 로우패스가 고역을 줄인다", () => {
    const open = peakOf(renderVoice(toneVoice({ startHz: 4000, endHz: 4000 }), { sampleRate: SR }));
    const closed = peakOf(renderVoice(toneVoice({ startHz: 4000, endHz: 4000 }, 500), { sampleRate: SR }));
    expect(closed).toBeLessThan(open * 0.1);
  });

  it("레이어 로우패스도 걸린다", () => {
    const open = peakOf(renderVoice(toneVoice({ startHz: 3000, endHz: 3000 }), { sampleRate: SR }));
    const closed = peakOf(renderVoice(toneVoice({ startHz: 3000, endHz: 3000, lowpassHz: 300 }), { sampleRate: SR }));
    expect(closed).toBeLessThan(open * 0.05);
  });

  it("밴드패스 노이즈는 중심 주파수 근처에 에너지가 모인다", () => {
    const out = renderVoice(noiseVoice("bandpass", 1000, 4), { sampleRate: SR, seed: 1 });
    expect(bandEnergyRatio(out, SR, 700, 1400)).toBeGreaterThan(0.6);
    expect(bandEnergyRatio(out, SR, 2500, 5000)).toBeLessThan(0.05);
  });

  it("같은 시드면 같은 결과, 다른 시드면 다른 노이즈", () => {
    const a = renderVoice(noiseVoice("lowpass", 800), { sampleRate: SR, seed: 1 });
    const b = renderVoice(noiseVoice("lowpass", 800), { sampleRate: SR, seed: 1 });
    const c = renderVoice(noiseVoice("lowpass", 800), { sampleRate: SR, seed: 2 });
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
  });
});

describe("envelopeAt 유지 구간(holdSec)", () => {
  it("어택 끝부터 holdSec 동안 최고점을 유지한 뒤 감쇠한다", () => {
    expect(envelopeAt(0.006, 1, 0.005, 0.06, 0.02)).toBe(1);
    expect(envelopeAt(0.024, 1, 0.005, 0.06, 0.02)).toBe(1);
    expect(envelopeAt(0.03, 1, 0.005, 0.06, 0.02)).toBeLessThan(1);
    expect(envelopeAt(0.03, 1, 0.005, 0.06, 0.02)).toBeGreaterThan(envelopeAt(0.03, 1, 0.005, 0.06));
    expect(envelopeAt(0.06, 1, 0.005, 0.06, 0.02)).toBeCloseTo(SILENCE, 9);
  });

  it("holdSec 이 없거나 0 이면 예전과 같다", () => {
    for (const t of [0, 0.002, 0.01, 0.04, 0.07]) {
      expect(envelopeAt(t, 0.8, 0.003, 0.05, 0)).toBe(envelopeAt(t, 0.8, 0.003, 0.05));
    }
  });

  it("유지가 감쇠 끝을 넘으면 감쇠 직전까지만 유지한다(값이 유한)", () => {
    for (const t of [0.01, 0.049, 0.05]) expect(Number.isFinite(envelopeAt(t, 1, 0.005, 0.05, 0.2))).toBe(true);
  });

  it("노이즈 레이어 holdSec 을 렌더에 반영한다(같은 시드에서 에너지가 더 크다)", () => {
    const plain = noiseVoice("bandpass", 1200, 1);
    const held: SynthVoice = { ...plain, noises: [{ ...plain.noises[0], holdSec: 0.02 }] };
    const e = (v: SynthVoice) => rmsOf(renderVoice(v, { sampleRate: SR, seed: 4 }));
    expect(e(held)).toBeGreaterThan(e(plain) * 1.3);
  });
});

describe("biquadCoefficients (Web Audio 명세 공식)", () => {
  it("로우패스 DC 이득은 1", () => {
    const c = biquadCoefficients("lowpass", 1000, 0, SR);
    expect((c.b0 + c.b1 + c.b2) / (1 + c.a1 + c.a2)).toBeCloseTo(1, 6);
  });
  it("밴드패스 DC 이득은 0", () => {
    const c = biquadCoefficients("bandpass", 1000, 2, SR);
    expect(c.b0 + c.b1 + c.b2).toBeCloseTo(0, 9);
  });
});
