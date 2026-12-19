/**
 * 합성 타건음 팩(Web Audio). 프리셋(synth-presets) 수치로 매 타건 짧은 소리를 만든다.
 *   레이어: 음원(사인 스윕 / 노이즈) → [필터] → 엔벨로프 게인 → 마스터 게인 → 마스터 로우패스 → 마스터 버스(리미터)
 * 오프라인 렌더러(synth-render)가 같은 그래프를 흉내 내서, 음량·대역은 단위 테스트로 검증한다.
 *
 * - 매 타건 미세 변주(varyVoice)로 머신건 효과를 막는다.
 * - 동시 보이스는 MAX_VOICES 까지. 넘으면 가장 오래된 보이스를 멈추고 노드를 정리한다.
 * - 음원이 모두 끝나면(onended) 만든 노드를 전부 disconnect 한다. 정리 중 예외는 삼킨다.
 * - 노이즈 버퍼는 컨텍스트마다 한 번만 만들어 모든 팩이 함께 쓴다.
 * - 잠든 컨텍스트에는 바로 예약하지 않는다(깨어날 때 밀린 소리가 몰아서 울리지 않게).
 *   깨운 뒤 LATE_PLAY_MS 안이면 마지막 누름을 한 번만 낸다.
 * - SSR·미지원·부분 지원 브라우저에서는 조용히 넘어간다.
 */
import { LATE_PLAY_MS, MAX_VOICES } from "./audio";
import { masterOutputOf } from "./master-bus";
import { createSharedAudioContext, type SharedAudioContext } from "./shared-context";
import { LOWPASS_Q_DB, SILENCE, TAIL_SEC, type NoiseLayer, type SynthPreset, type SynthVoice, type ToneLayer } from "./synth-presets";
import { holdEndSec } from "./synth-render";
import { varyVoice } from "./synth-variation";
import type { SoundPack } from "./types";
import { createVoicePool, type Voice, type VoicePool } from "./voice-pool";

export interface SynthPackDeps {
  audio: SharedAudioContext;
  pool?: VoicePool;
  /** 0~1 난수(변주·노이즈 시작 위치) */
  random?: () => number;
  now?: () => number;
}

/** 예약 여유: 과거 시각에 예약하면 어택이 잘려 클릭이 날 수 있다 */
const LOOKAHEAD_SEC = 0.005;
/** 공유 노이즈 버퍼 길이. 타건마다 다른 위치에서 읽어 결이 매번 다르다 */
export const NOISE_BUFFER_SEC = 0.5;

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

/** 컨텍스트마다 한 번만 만드는 백색 노이즈 버퍼 */
const noiseBufferFor = (ctx: AudioContext): AudioBuffer => {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const length = Math.max(1, Math.round(ctx.sampleRate * NOISE_BUFFER_SEC));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffers.set(ctx, buffer);
  return buffer;
};

const clampVolume = (volume: number): number => (Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0);

const disconnectQuietly = (node: AudioNode): void => {
  try {
    node.disconnect();
  } catch {
    // 이미 정리됨
  }
};

const stopQuietly = (source: AudioScheduledSourceNode): void => {
  try {
    source.stop();
  } catch {
    // 이미 멈춤
  }
};

/** 엔벨로프: 바닥값 → 선형 어택 → [유지] → 지수 감쇠(클릭 없음). synth-render 의 envelopeAt 과 같은 모양 */
const envelope = (
  ctx: AudioContext,
  t0: number,
  level: number,
  attackSec: number,
  decaySec: number,
  holdSec = 0,
): GainNode => {
  const env = ctx.createGain();
  env.gain.setValueAtTime(SILENCE, t0);
  env.gain.linearRampToValueAtTime(level, t0 + attackSec);
  const holdEnd = holdEndSec(attackSec, decaySec, holdSec);
  if (holdEnd > attackSec) env.gain.setValueAtTime(level, t0 + holdEnd);
  env.gain.exponentialRampToValueAtTime(SILENCE, t0 + decaySec);
  return env;
};

const lowpass = (ctx: AudioContext, hz: number, t0: number): BiquadFilterNode => {
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(hz, t0);
  f.Q.setValueAtTime(LOWPASS_Q_DB, t0);
  return f;
};

/** 한 번의 타건을 이루는 노드 묶음 */
interface Graph {
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
}

const buildTone = (ctx: AudioContext, g: Graph, layer: ToneLayer, t0: number, out: AudioNode): void => {
  const osc = ctx.createOscillator();
  g.nodes.push(osc);
  osc.type = "sine";
  osc.frequency.setValueAtTime(layer.startHz, t0);
  osc.frequency.exponentialRampToValueAtTime(layer.endHz, t0 + layer.sweepSec);
  let head: AudioNode = osc;
  if (layer.lowpassHz !== undefined) {
    const f = lowpass(ctx, layer.lowpassHz, t0);
    g.nodes.push(f);
    head.connect(f);
    head = f;
  }
  const env = envelope(ctx, t0, layer.level, layer.attackSec, layer.decaySec);
  g.nodes.push(env);
  head.connect(env).connect(out);
  osc.start(t0);
  osc.stop(t0 + layer.decaySec + TAIL_SEC);
  g.sources.push(osc);
};

const buildNoise = (
  ctx: AudioContext,
  g: Graph,
  layer: NoiseLayer,
  t0: number,
  out: AudioNode,
  random: () => number,
): void => {
  const src = ctx.createBufferSource();
  g.nodes.push(src);
  src.buffer = noiseBufferFor(ctx);
  const filter = ctx.createBiquadFilter();
  g.nodes.push(filter);
  filter.type = layer.filter;
  filter.frequency.setValueAtTime(layer.hz, t0);
  filter.Q.setValueAtTime(layer.filter === "lowpass" ? LOWPASS_Q_DB : (layer.q ?? 1), t0);
  const env = envelope(ctx, t0, layer.level, layer.attackSec, layer.decaySec, layer.holdSec);
  g.nodes.push(env);
  src.connect(filter).connect(env).connect(out);
  const playSec = layer.decaySec + TAIL_SEC;
  const offset = Math.max(0, NOISE_BUFFER_SEC - playSec) * Math.min(1, Math.max(0, random()));
  src.start(t0, offset);
  src.stop(t0 + playSec);
  g.sources.push(src);
};

/** 그래프를 만들고 예약한다. 실패하면 만든 노드를 정리하고 예외를 다시 던진다 */
const buildVoice = (ctx: AudioContext, voice: SynthVoice, volume: number, random: () => number): Graph => {
  const g: Graph = { nodes: [], sources: [] };
  try {
    const t0 = ctx.currentTime + LOOKAHEAD_SEC;
    const master = lowpass(ctx, voice.masterLowpassHz, t0);
    g.nodes.push(master);
    const gain = ctx.createGain();
    g.nodes.push(gain);
    gain.gain.setValueAtTime(voice.masterGain * volume, t0);
    gain.connect(master);
    master.connect(masterOutputOf(ctx));
    for (const t of voice.tones) buildTone(ctx, g, t, t0, gain);
    for (const n of voice.noises) buildNoise(ctx, g, n, t0, gain, random);
    return g;
  } catch (error) {
    for (const s of g.sources) stopQuietly(s);
    for (const n of g.nodes) disconnectQuietly(n);
    throw error;
  }
};

export const createSynthPack = (preset: SynthPreset, deps: SynthPackDeps): SoundPack => {
  const pool = deps.pool ?? createVoicePool(MAX_VOICES);
  const random = deps.random ?? Math.random;
  const now = deps.now ?? Date.now;
  const { audio } = deps;
  /** 잠든 동안 누른 마지막 소리 */
  let pending: { volume: number; at: number } | null = null;

  const start = (ctx: AudioContext, volume: number): void => {
    let graph: Graph;
    try {
      graph = buildVoice(ctx, varyVoice(preset, random), volume, random);
    } catch {
      return; // 노드 생성 실패 — 다음 누름은 계속 난다
    }
    let released = false;
    let ended = 0;
    const voice: Voice = {
      stop: () => {
        for (const s of graph.sources) stopQuietly(s);
        release();
      },
    };
    const release = () => {
      if (released) return;
      released = true;
      for (const n of graph.nodes) disconnectQuietly(n);
      pool.remove(voice);
    };
    for (const s of graph.sources) {
      s.onended = () => {
        ended++;
        if (ended >= graph.sources.length) release();
      };
    }
    pool.add(voice);
  };

  const playWhenAwake = (volume: number): void => {
    pending = { volume, at: now() };
    void audio.prepare().then(() => {
      const p = pending;
      pending = null;
      if (!p || now() - p.at > LATE_PLAY_MS) return;
      const ctx = audio.context();
      if (ctx && (ctx.state as string) === "running") start(ctx, p.volume);
    });
  };

  return {
    id: preset.id,
    label: preset.label,
    context: audio.context,
    unlock: audio.unlock,
    prepare: audio.prepare,
    play: (volume) => {
      const v = clampVolume(volume);
      if (v <= 0) return;
      const ctx = audio.context();
      if (!ctx) return;
      // 깨우는 중이면(pending) 그 누름을 바꿔 끼운다: 깨어날 때 한 번만 난다
      if ((ctx.state as string) === "running" && !pending) start(ctx, v);
      else playWhenAwake(v);
    },
  };
};

/** 브라우저 기본: 합성 팩이 함께 쓰는 컨텍스트·보이스 풀 */
export const createBrowserSynthDeps = (): SynthPackDeps => ({
  audio: createSharedAudioContext(),
  pool: createVoicePool(MAX_VOICES),
});
