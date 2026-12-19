/**
 * 다중 원샷 샘플 팩: MIT/CC0·자체 제작 WAV 샘플(출처 public/sounds/CREDITS.md) 여러 개를 번갈아 내는 타건음 팩(구름·나무·물방울·조약돌·연필).
 *   BufferSource(playbackRate 변주) → 게인(음량 × 팩 레벨 × 게인 변주) → 마스터 버스(헤드룸 + 리미터)
 *
 * - 직전 샘플은 피해서 고르고(pickSampleIndex), 매 타건 미세 피치·게인을 바꾼다(sampleVariation).
 * - 합성 팩과 같은 공유 AudioContext·보이스 풀을 쓴다. 한도를 넘으면 가장 오래된 보이스를 멈추고 정리한다.
 * - preload·첫 prepare 때 WAV 를 병렬로 받아 디코딩해 캐시한다(sample-loader). 실패하면 다음 기회에 다시.
 * - 아직 버퍼가 없으면(디코딩 전·네트워크 오류) 같은 프리셋의 합성 소리로 폴백한다(무음 공백 없음).
 * - 잠든 컨텍스트에는 바로 예약하지 않고, 깨어나면 LATE_PLAY_MS 안의 마지막 누름만 한 번 낸다.
 * - SSR·미지원·부분 지원 브라우저에서는 예외 없이 조용히 넘어간다.
 */
import { LATE_PLAY_MS, MAX_VOICES } from "./audio";
import { masterOutputOf } from "./master-bus";
import { browserFetchBytes, createSampleLoader, type FetchBytes } from "./sample-loader";
import { pickSampleIndex, sampleVariation } from "./sample-variation";
import { createSynthPack, type SynthPackDeps } from "./synth-pack";
import type { SynthPreset } from "./synth-presets";
import type { SoundPack } from "./types";
import { createVoicePool, type Voice } from "./voice-pool";

/** 샘플 팩 기본 레벨(음량 1 기준). 샘플은 -3dBFS 로 정규화돼 있어 조금 내려 합성 팩과 비슷하게 맞춘다 */
export const MULTI_SAMPLE_LEVEL = 0.8;
/** 예약 여유: 과거 시각에 예약하면 어택이 잘려 클릭이 날 수 있다 */
const LOOKAHEAD_SEC = 0.005;

export interface MultiSamplePackOptions {
  /** id·label·합성 폴백 소리 */
  preset: SynthPreset;
  urls: readonly string[];
  level?: number;
}

export interface MultiSamplePackDeps extends SynthPackDeps {
  fetchBytes?: FetchBytes;
}

const clampVolume = (volume: number): number => (Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0);

const isRunning = (ctx: AudioContext): boolean => (ctx.state as string) === "running";

const quietly = (fn: () => void): void => {
  try {
    fn();
  } catch {
    // 이미 정리됨·미지원
  }
};

const setParam = (p: AudioParam | undefined, value: number, at: number): void => {
  if (!p) return;
  if (typeof p.setValueAtTime === "function") p.setValueAtTime(value, at);
  else p.value = value;
};

export const createMultiSamplePack = (options: MultiSamplePackOptions, deps: MultiSamplePackDeps): SoundPack => {
  const pool = deps.pool ?? createVoicePool(MAX_VOICES);
  const random = deps.random ?? Math.random;
  const now = deps.now ?? Date.now;
  const level = options.level ?? MULTI_SAMPLE_LEVEL;
  const { audio } = deps;
  const synth = createSynthPack(options.preset, { ...deps, pool });
  const loader = createSampleLoader(options.urls, deps.fetchBytes ?? browserFetchBytes);
  let last: number | null = null;
  /** 잠든 동안 누른 마지막 소리 */
  let pending: { volume: number; at: number } | null = null;

  const load = (): Promise<void> => {
    const ctx = audio.context();
    return ctx ? loader.load(ctx) : Promise.resolve();
  };

  const start = (ctx: AudioContext, buffers: readonly AudioBuffer[], volume: number): void => {
    const index = pickSampleIndex(buffers.length, last, random);
    const buffer = buffers[index];
    if (!buffer) return;
    const { rate, gain: vary } = sampleVariation(random);
    const nodes: AudioNode[] = [];
    let source: AudioBufferSourceNode;
    try {
      const t0 = ctx.currentTime + LOOKAHEAD_SEC;
      source = ctx.createBufferSource();
      nodes.push(source);
      source.buffer = buffer;
      setParam(source.playbackRate, rate, t0);
      const gain = ctx.createGain();
      nodes.push(gain);
      setParam(gain.gain, volume * level * vary, t0);
      source.connect(gain).connect(masterOutputOf(ctx));
      source.start(t0);
    } catch {
      for (const n of nodes) quietly(() => n.disconnect());
      return; // 다음 누름은 계속 난다
    }
    last = index;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      for (const n of nodes) quietly(() => n.disconnect());
      pool.remove(voice);
    };
    const voice: Voice = {
      stop: () => {
        quietly(() => source.stop());
        release();
      },
    };
    source.onended = release;
    pool.add(voice);
  };

  const playWhenAwake = (volume: number): void => {
    pending = { volume, at: now() };
    void audio.prepare().then(() => {
      const p = pending;
      pending = null;
      const ctx = audio.context();
      const buffers = loader.buffers();
      if (!p || now() - p.at > LATE_PLAY_MS || !ctx || !isRunning(ctx) || !buffers) return;
      start(ctx, buffers, p.volume);
    });
  };

  return {
    id: options.preset.id,
    label: options.preset.label,
    context: audio.context,
    unlock: audio.unlock,
    preload: load,
    prepare: async () => {
      await audio.prepare();
      await load();
    },
    play: (volume) => {
      const v = clampVolume(volume);
      if (v <= 0) return;
      const buffers = loader.buffers();
      if (!buffers) {
        void load();
        synth.play(v);
        return;
      }
      const ctx = audio.context();
      if (!ctx) return;
      if (isRunning(ctx) && !pending) start(ctx, buffers, v);
      else playWhenAwake(v);
    },
  };
};
