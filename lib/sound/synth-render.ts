/**
 * 합성 타건음 오프라인 렌더러(순수 함수, 테스트·스펙트럼 검증용).
 * synth-pack 이 Web Audio 로 만드는 그래프를 같은 수식으로 흉내 낸다.
 *   레이어: 음원(사인 스윕 / 노이즈) → [필터] → 엔벨로프 게인 → 마스터 게인 → 마스터 로우패스
 * - 주파수: setValueAtTime(start) → exponentialRampToValueAtTime(end, sweep) 와 같은 지수 곡선
 * - 엔벨로프: setValueAtTime(SILENCE) → linearRamp(level, attack) → [setValueAtTime(level, hold 끝)] → exponentialRamp(SILENCE, decay)
 * - 필터: Web Audio 명세의 BiquadFilterNode 계수(lowpass 의 Q 는 dB, bandpass 의 Q 는 선형)
 * - 노이즈: 시드 고정 난수(같은 시드면 같은 결과)
 */
import { LOWPASS_Q_DB, SILENCE, TAIL_SEC, type NoiseLayer, type SynthVoice, type ToneLayer } from "./synth-presets";

export interface RenderOptions {
  sampleRate: number;
  /** 설정 음량 0~1 (기본 1) */
  volume?: number;
  /** 노이즈 시드 */
  seed?: number;
}

export interface BiquadCoefficients {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

/** Web Audio 명세(Audio EQ Cookbook) 계수, a0 로 정규화 */
export const biquadCoefficients = (
  type: "lowpass" | "bandpass",
  hz: number,
  q: number,
  sampleRate: number,
): BiquadCoefficients => {
  const w0 = (2 * Math.PI * Math.min(hz, sampleRate / 2 - 1)) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  if (type === "lowpass") {
    const alpha = sin / (2 * 10 ** (q / 20));
    const a0 = 1 + alpha;
    return { b0: (1 - cos) / 2 / a0, b1: (1 - cos) / a0, b2: (1 - cos) / 2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
  }
  const alpha = sin / (2 * Math.max(q, 1e-4));
  const a0 = 1 + alpha;
  return { b0: alpha / a0, b1: 0, b2: -alpha / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
};

/** 제자리 biquad (Direct Form I) */
const applyBiquad = (x: Float64Array, c: BiquadCoefficients): void => {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    x[i] = y0;
  }
};

/** 유지 구간 끝 시각(감쇠 시작). 감쇠 끝을 넘지 않게 자른다 */
export const holdEndSec = (attackSec: number, decaySec: number, holdSec = 0): number =>
  Math.min(attackSec + Math.max(0, holdSec), attackSec + (decaySec - attackSec) * 0.9);

/** 엔벨로프 값(시작 0초 기준): 바닥값 → 선형 어택 → [유지] → 지수 감쇠 */
export const envelopeAt = (t: number, level: number, attackSec: number, decaySec: number, holdSec = 0): number => {
  if (t <= 0) return SILENCE;
  if (t < attackSec) return SILENCE + ((level - SILENCE) * t) / attackSec;
  const holdEnd = holdEndSec(attackSec, decaySec, holdSec);
  if (t <= holdEnd && holdEnd > attackSec) return level;
  if (t < decaySec) return level * (SILENCE / level) ** ((t - holdEnd) / (decaySec - holdEnd));
  return SILENCE;
};

/** mulberry32: 작고 빠른 시드 난수 */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const renderTone = (layer: ToneLayer, length: number, sr: number): Float64Array => {
  const out = new Float64Array(length);
  const stopAt = layer.decaySec + TAIL_SEC;
  const ratio = layer.endHz / layer.startHz;
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sr;
    if (t >= stopAt) break;
    out[i] = Math.sin(phase);
    const hz = t < layer.sweepSec ? layer.startHz * ratio ** (t / layer.sweepSec) : layer.endHz;
    phase += (2 * Math.PI * hz) / sr;
  }
  if (layer.lowpassHz !== undefined) applyBiquad(out, biquadCoefficients("lowpass", layer.lowpassHz, LOWPASS_Q_DB, sr));
  for (let i = 0; i < length; i++) out[i] *= envelopeAt(i / sr, layer.level, layer.attackSec, layer.decaySec);
  return out;
};

const renderNoise = (layer: NoiseLayer, length: number, sr: number, random: () => number): Float64Array => {
  const out = new Float64Array(length);
  const stopAt = layer.decaySec + TAIL_SEC;
  for (let i = 0; i < length && i / sr < stopAt; i++) out[i] = random() * 2 - 1;
  const q = layer.filter === "lowpass" ? LOWPASS_Q_DB : (layer.q ?? 1);
  applyBiquad(out, biquadCoefficients(layer.filter, layer.hz, q, sr));
  for (let i = 0; i < length; i++) out[i] *= envelopeAt(i / sr, layer.level, layer.attackSec, layer.decaySec, layer.holdSec);
  return out;
};

/** 한 번의 타건을 렌더한다. 길이 = durationSec + TAIL_SEC */
export const renderVoice = (voice: SynthVoice, options: RenderOptions): Float32Array => {
  const sr = options.sampleRate;
  const length = Math.round((voice.durationSec + TAIL_SEC) * sr);
  const random = seeded(options.seed ?? 1);
  const bus = new Float64Array(length);
  const layers = [
    ...voice.tones.map((t) => renderTone(t, length, sr)),
    ...voice.noises.map((n) => renderNoise(n, length, sr, random)),
  ];
  for (const layer of layers) for (let i = 0; i < length; i++) bus[i] += layer[i];
  const gain = voice.masterGain * Math.min(1, Math.max(0, options.volume ?? 1));
  for (let i = 0; i < length; i++) bus[i] *= gain;
  applyBiquad(bus, biquadCoefficients("lowpass", voice.masterLowpassHz, LOWPASS_Q_DB, sr));
  return Float32Array.from(bus);
};
