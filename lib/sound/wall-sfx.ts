/**
 * 벽 뚫기 효과음(Web Audio API 합성). 종이·연필·고무 도장 재질에 맞춘 짧은 소리만.
 * - pass : 종이 찢어짐(밴드패스 노이즈) + 도장 "탁"(피치가 떨어지는 톤). 콤보가 오를수록 반음씩 높아진다(상한 12).
 * - crash: 나무 저음 "툭"(사인이 낮게 떨어짐) + 둔한 노이즈.
 * - tick : 임박 때 절제된 저음 똑딱 하나(벽마다 최대 2번은 화면 쪽이 정한다).
 * - boss : 도장 "쿵" + 경쾌한 세 음 화음.
 *
 * 공유·안전(quiz-sfx·stamp-sfx 와 같은 규칙)
 * - 컨텍스트를 따로 만들지 않고 고른 키 소리 팩의 AudioContext 를 함께 쓴다. 출력은 마스터 버스(헤드룸 + 리미터).
 * - 소리 끄기(OFF)·볼륨 0 이면 내지 않는다. 컨텍스트가 running 이 아니면 예약하지 않고 깨우기만 한다.
 * - 재생이 끝나면 노드를 끊는다. SSR·미지원 브라우저에서는 조용히 넘어간다.
 * - 타건음은 사용자가 고른 팩 그대로(여기서 내지 않는다).
 */
import { masterOutputOf } from "./master-bus";
import { OFF, SOUND_PACKS, getSoundPack } from "./packs";
import { getSoundSettings, type SoundSettings } from "./settings";

export type WallSoundKind = "pass" | "crash" | "tick" | "boss";

export interface WallSfxDeps {
  getContext: () => AudioContext | null;
  getSettings: () => SoundSettings;
  unlock?: () => void;
}

export type WallVoice =
  | { type: "tone"; wave: OscillatorType; startHz: number; endHz: number; at: number; peak: number; decaySec: number }
  | { type: "noise"; filter: BiquadFilterType; hz: number; q: number; at: number; peak: number; decaySec: number };

/** 설정 볼륨 1 기준 마스터 레벨 */
export const WALL_SFX_LEVEL = 0.6;
const SILENCE = 0.0001;
const ATTACK_SEC = 0.003;
const TAIL_SEC = 0.02;
const NOISE_SEC = 0.2;
const LEAD_SEC = 0.01;

/** 콤보 → 음정 배율(반음씩, 12 에서 멈춤) */
export const comboPitchRatio = (combo: number): number => 2 ** (Math.min(12, Math.max(0, Math.floor(combo))) / 12);

/** 어떤 소리를 어떤 겹으로 낼지(순수) */
export const wallSoundPlan = (kind: WallSoundKind, combo: number): WallVoice[] => {
  switch (kind) {
    case "pass": {
      const r = comboPitchRatio(combo);
      return [
        { type: "noise", filter: "bandpass", hz: 2600, q: 0.9, at: 0, peak: 0.3, decaySec: 0.12 },
        { type: "noise", filter: "highpass", hz: 4200, q: 0.7, at: 0.03, peak: 0.12, decaySec: 0.07 },
        { type: "tone", wave: "triangle", startHz: 520 * r, endHz: 260 * r, at: 0.045, peak: 0.26, decaySec: 0.1 },
      ];
    }
    case "crash":
      return [
        { type: "tone", wave: "sine", startHz: 210, endHz: 72, at: 0, peak: 0.55, decaySec: 0.2 },
        { type: "tone", wave: "triangle", startHz: 320, endHz: 300, at: 0, peak: 0.14, decaySec: 0.05 },
        { type: "noise", filter: "lowpass", hz: 900, q: 0.6, at: 0, peak: 0.16, decaySec: 0.08 },
      ];
    case "tick":
      return [{ type: "tone", wave: "triangle", startHz: 360, endHz: 330, at: 0, peak: 0.22, decaySec: 0.05 }];
    case "boss":
      return [
        { type: "tone", wave: "sine", startHz: 150, endHz: 50, at: 0, peak: 0.38, decaySec: 0.2 },
        { type: "noise", filter: "lowpass", hz: 2200, q: 0.7, at: 0, peak: 0.12, decaySec: 0.06 },
        { type: "tone", wave: "triangle", startHz: 523.25, endHz: 523.25, at: 0.08, peak: 0.12, decaySec: 0.32 },
        { type: "tone", wave: "triangle", startHz: 659.25, endHz: 659.25, at: 0.12, peak: 0.12, decaySec: 0.32 },
        { type: "tone", wave: "triangle", startHz: 783.99, endHz: 783.99, at: 0.16, peak: 0.12, decaySec: 0.4 },
      ];
  }
};

/** 겹이 모두 겹친다고 쳤을 때의 최고 레벨(설정 볼륨은 0~1 로 자른다) */
export const wallPeakLevel = (kind: WallSoundKind, volume: number): number => {
  const v = Math.min(1, Math.max(0, volume));
  return WALL_SFX_LEVEL * v * wallSoundPlan(kind, 12).reduce((sum, voice) => sum + voice.peak, 0);
};

const sharedPack = () => getSoundPack(getSoundSettings().pack) ?? SOUND_PACKS[0];

const browserDeps = (): WallSfxDeps => ({
  getContext: () => (typeof window === "undefined" ? null : (sharedPack().context?.() ?? null)),
  getSettings: getSoundSettings,
  unlock: () => sharedPack().unlock?.(),
});

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();
const noiseBufferOf = (ctx: AudioContext): AudioBuffer => {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const length = Math.max(1, Math.round(ctx.sampleRate * NOISE_SEC));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffers.set(ctx, buffer);
  return buffer;
};

const disconnectAll = (nodes: readonly AudioNode[]) => {
  for (const n of nodes) {
    try {
      n.disconnect();
    } catch {
      // 이미 끊김
    }
  }
};

const renderVoice = (ctx: AudioContext, out: AudioNode, voice: WallVoice, t0: number, nodes: AudioNode[]): AudioScheduledSourceNode => {
  const start = t0 + voice.at;
  const gain = ctx.createGain();
  nodes.push(gain);
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.linearRampToValueAtTime(voice.peak, start + ATTACK_SEC);
  gain.gain.exponentialRampToValueAtTime(SILENCE, start + voice.decaySec);
  gain.connect(out);
  let src: AudioScheduledSourceNode;
  if (voice.type === "tone") {
    const osc = ctx.createOscillator();
    osc.type = voice.wave;
    osc.frequency.setValueAtTime(voice.startHz, start);
    if (voice.endHz !== voice.startHz) osc.frequency.exponentialRampToValueAtTime(voice.endHz, start + voice.decaySec * 0.8);
    osc.connect(gain);
    src = osc;
  } else {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBufferOf(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = voice.filter;
    filter.frequency.setValueAtTime(voice.hz, start);
    filter.Q.setValueAtTime(voice.q, start);
    noise.connect(filter);
    filter.connect(gain);
    nodes.push(filter);
    src = noise;
  }
  nodes.push(src);
  src.start(start);
  src.stop(start + voice.decaySec + TAIL_SEC);
  return src;
};

const render = (ctx: AudioContext, kind: WallSoundKind, combo: number, volume: number) => {
  const nodes: AudioNode[] = [];
  const sources: AudioScheduledSourceNode[] = [];
  try {
    const master = ctx.createGain();
    nodes.push(master);
    master.gain.setValueAtTime(WALL_SFX_LEVEL * Math.min(1, volume), ctx.currentTime);
    master.connect(masterOutputOf(ctx));
    const t0 = ctx.currentTime + LEAD_SEC;
    for (const voice of wallSoundPlan(kind, combo)) sources.push(renderVoice(ctx, master, voice, t0, nodes));
    let left = sources.length;
    for (const src of sources) {
      src.onended = () => {
        left -= 1;
        if (left <= 0) disconnectAll(nodes);
      };
    }
  } catch {
    for (const src of sources) {
      try {
        src.stop();
      } catch {
        // 이미 멈춤
      }
    }
    disconnectAll(nodes);
  }
};

export const createWallSfxPlayer = (deps: WallSfxDeps = browserDeps()): ((kind: WallSoundKind, combo?: number) => void) => {
  const wake = (context: AudioContext) => {
    try {
      if (deps.unlock) deps.unlock();
      else void Promise.resolve(context.resume?.()).catch(() => {});
    } catch {
      // 다음 제스처 때 다시
    }
  };
  return (kind, combo = 0) => {
    const { pack, volume } = deps.getSettings();
    if (pack === OFF || volume <= 0) return;
    let context: AudioContext | null;
    try {
      context = deps.getContext();
    } catch {
      context = null;
    }
    if (!context) return;
    if ((context.state as string) !== "running") {
      wake(context);
      return;
    }
    render(context, kind, combo, volume);
  };
};

const defaultWallSfx = createWallSfxPlayer();

/** 벽 뚫기 효과음. pass 는 콤보를 넘기면 음정이 오른다 */
export const playWallSound = (kind: WallSoundKind, combo?: number): void => {
  defaultWallSfx(kind, combo);
};
