/**
 * 오늘의 필사 출석 도장 효과음(Web Audio API): 나무 손잡이 고무 도장을 종이에 "쾅!" 찍는 소리.
 * 소리 끄기(OFF)·볼륨 설정과 연동한다.
 *
 * 샘플 우선: public/sounds/stamp/stamp.wav(CC0 자체 제작, 출처 public/sounds/CREDITS.md)를 받아 디코딩해 두고 그것을 낸다.
 *   preloadStampSound() 가 페이지를 열 때(preloadSounds), prepareStampSound() 가 필사 카드 제스처 때 미리 받는다. 아직 없거나 실패하면 아래 합성 소리로 폴백한다.
 * - 마지막 글자 타건음에 묻히지 않게 STAMP_DELAY_SEC(60ms) 뒤에 예약한다("사각 → 쾅!").
 * - 출력은 마스터 버스(헤드룸 + 리미터). 재생이 끝나면 노드를 정리한다.
 *
 * 합성 폴백은 네 겹
 * - 쿵(thump): sine 이 약 150Hz 에서 46Hz 로 115ms 안에 떨어지는 피치 드롭. 책상에 묵직하게 닿는 무게감.
 * - 나무 몸통(body): 280Hz triangle 을 40ms 안에 감쇠. 도장 손잡이가 "똑" 울리는 짧은 나무 결.
 * - 펀치(punch): triangle 이 900Hz 에서 220Hz 로 떨어지는 짧은 타격. 저역이 안 나는 폰 스피커에서도 "쾅"이 들린다.
 * - 종이 사각임(paper): 로우패스로 거른 노이즈를 65ms. 고무 면과 인주가 종이에 눌리는 질감.
 * - 버스: 마스터 게인 → 로우패스 → 마스터 버스로 모아 거친 고역을 둥글린다.
 *
 * 클리핑 없음: 마스터 레벨 × (네 겹 최고값의 합) 이 최대 볼륨에서도 1 보다 확실히 작게 맞췄다(stampPeakLevel).
 *
 * 공유·안전(countdown-sfx·quiz-sfx 와 같은 규칙)
 * - 컨텍스트를 따로 만들지 않고 키 소리 팩의 AudioContext 를 함께 쓴다. 그래서 키 입력 제스처 때 깨운 오디오로 바로 난다.
 * - 컨텍스트 고르기(pickContext): 필사 카드에서 연필 소리를 켰으면 연필(합성 팩) 공유 컨텍스트. 아니면 전역 팩 컨텍스트가
 *   깨어 있을 때 그것, 아니면 깨어 있는 합성 공유 컨텍스트, 둘 다 잠들었으면 전역 팩을 깨우기만 한다.
 *   (레트로 샘플 팩은 컨텍스트를 따로 쓰므로, 전역 레트로 + 연필 켬이면 타자로 깨어난 것은 합성 쪽뿐이다)
 * - 연필 소리를 켰으면 전역에서 소리를 껐어도(OFF) 저장된 음량으로 낸다(typingSoundChoice 와 같은 규칙). 음량 0 이면 언제나 조용.
 * - 컨텍스트가 running 이 아니면 바로 예약하지 않고 깨운 뒤, STAMP_WAKE_RETRY_MS 뒤에 깨어났으면 그때 한 번 낸다
 *   (계속 잠들어 있으면 내지 않는다: 나중에 밀린 소리가 몰아서 나지 않게).
 * - 모든 음원은 stop 을 예약하고, 마지막 음원이 끝나면 만든 노드를 모두 disconnect 한다.
 * - SSR·Web Audio 미지원·부분 지원 브라우저에서는 예외 없이 조용히 넘어간다.
 */
import { masterOutputOf } from "./master-bus";
import { OFF, SOUND_PACKS, getSoundPack, getSynthAudioManager } from "./packs";
import { browserFetchBytes, createSampleLoader, type SampleLoader } from "./sample-loader";
import { getSoundSettings, type SoundSettings } from "./settings";

export interface StampSfxDeps {
  /** 함께 쓸 AudioContext(전역 키 소리 팩의 것) */
  getContext: () => AudioContext | null;
  getSettings: () => SoundSettings;
  /** 잠든 전역 팩 컨텍스트 깨우기. 없으면 context.resume() */
  unlock?: () => void;
  /** 합성 팩(연필 등)이 함께 쓰는 공유 AudioContext. 없으면 전역 팩 컨텍스트만 쓴다 */
  getSharedContext?: () => AudioContext | null;
  /** 잠든 공유 컨텍스트 깨우기. 없으면 context.resume() */
  unlockShared?: () => void;
  /** 녹음 샘플 로더. 없거나 아직 버퍼가 없으면 합성 소리 */
  sample?: Pick<SampleLoader, "buffers" | "load">;
  /** 깨운 뒤 다시 확인할 때 쓰는 타이머. 기본 setTimeout */
  schedule?: (fn: () => void, ms: number) => void;
}

export interface StampSoundOptions {
  /** 필사 카드에서 연필 소리를 켰는지(전역 팩 대신 연필 팩으로 치는 중) */
  pencilOn?: boolean;
}

export const STAMP_SAMPLE_URL = "/sounds/stamp/stamp.wav";
/** 샘플 레벨(설정 볼륨 1 기준). 샘플은 -3dBFS 로 정규화돼 있다 */
export const STAMP_SAMPLE_LEVEL = 0.95;
/** 마지막 타건음 뒤 이만큼 띄워 "쾅!" 을 예약한다 */
export const STAMP_DELAY_SEC = 0.06;
/** 잠든 컨텍스트를 깨운 뒤 다시 확인하기까지 */
export const STAMP_WAKE_RETRY_MS = 120;

export const STAMP_SFX = {
  /** 마스터 레벨(설정 볼륨 1 기준) */
  masterLevel: 0.62,
  busLowpassHz: 3600,
  thump: { startHz: 150, endHz: 46, dropSec: 0.115, peak: 0.72, attackSec: 0.003, decaySec: 0.22 },
  body: { hz: 280, peak: 0.3, attackSec: 0.002, decaySec: 0.04 },
  punch: { startHz: 900, endHz: 220, dropSec: 0.05, peak: 0.22, attackSec: 0.002, decaySec: 0.09 },
  paper: { peak: 0.24, attackSec: 0.002, decaySec: 0.065, lowpassHz: 2200 },
} as const;

/** 최대 볼륨에서도 합친 최고 레벨이 1 을 넘지 않는다(설정 볼륨은 0~1 로 자른다) */
export const stampPeakLevel = (volume: number): number => {
  const v = Math.min(1, Math.max(0, volume));
  return STAMP_SFX.masterLevel * v * (STAMP_SFX.thump.peak + STAMP_SFX.body.peak + STAMP_SFX.punch.peak + STAMP_SFX.paper.peak);
};

/** 엔벨로프 바닥값. 0 에서 시작·끝내지 않아 클릭이 없고 지수 램프도 쓸 수 있다 */
const SILENCE = 0.0001;
const TAIL_SEC = 0.02;
const NOISE_SEC = 0.08;

const sharedPack = () => getSoundPack(getSoundSettings().pack) ?? SOUND_PACKS[0];

/** 앱 전체가 함께 쓰는 도장 샘플 로더(한 번만 받는다) */
const stampSample = createSampleLoader([STAMP_SAMPLE_URL], browserFetchBytes);

const browserDeps = (): StampSfxDeps => ({
  getContext: () => (typeof window === "undefined" ? null : (sharedPack().context?.() ?? null)),
  getSettings: getSoundSettings,
  unlock: () => sharedPack().unlock?.(),
  getSharedContext: () => (typeof window === "undefined" ? null : getSynthAudioManager().context()),
  unlockShared: () => getSynthAudioManager().unlock(),
  sample: stampSample,
  schedule: (fn, ms) => {
    setTimeout(fn, ms);
  },
});

interface Voice {
  ctx: AudioContext;
  bus: AudioNode;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
}

const track = <T extends AudioNode>(v: Voice, node: T): T => {
  v.nodes.push(node);
  return node;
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

const envelopeGain = (v: Voice, start: number, peak: number, attackSec: number, decaySec: number): GainNode => {
  const gain = track(v, v.ctx.createGain());
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.linearRampToValueAtTime(peak, start + attackSec);
  gain.gain.exponentialRampToValueAtTime(SILENCE, start + decaySec);
  gain.connect(v.bus);
  return gain;
};

const schedule = (v: Voice, src: AudioScheduledSourceNode, start: number, decaySec: number) => {
  v.sources.push(src);
  src.start(start);
  src.stop(start + decaySec + TAIL_SEC);
};

/** 컨텍스트마다 한 번 만든 짧은 흰 노이즈 */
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

/** 마스터 게인 → 로우패스 → 출력 */
const openVoice = (v: Voice, level: number, at: number) => {
  const master = track(v, v.ctx.createGain());
  master.gain.setValueAtTime(level, at);
  const lowpass = track(v, v.ctx.createBiquadFilter());
  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(STAMP_SFX.busLowpassHz, at);
  lowpass.Q.setValueAtTime(0.5, at);
  master.connect(lowpass);
  lowpass.connect(masterOutputOf(v.ctx));
  v.bus = master;
};

const thump = (v: Voice, t0: number) => {
  const { startHz, endHz, dropSec, peak, attackSec, decaySec } = STAMP_SFX.thump;
  const osc = track(v, v.ctx.createOscillator());
  osc.type = "sine";
  osc.frequency.setValueAtTime(startHz, t0);
  osc.frequency.exponentialRampToValueAtTime(endHz, t0 + dropSec);
  osc.connect(envelopeGain(v, t0, peak, attackSec, decaySec));
  schedule(v, osc, t0, decaySec);
};

const body = (v: Voice, t0: number) => {
  const { hz, peak, attackSec, decaySec } = STAMP_SFX.body;
  const osc = track(v, v.ctx.createOscillator());
  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz, t0);
  osc.connect(envelopeGain(v, t0, peak, attackSec, decaySec));
  schedule(v, osc, t0, decaySec);
};

const punch = (v: Voice, t0: number) => {
  const { startHz, endHz, dropSec, peak, attackSec, decaySec } = STAMP_SFX.punch;
  const osc = track(v, v.ctx.createOscillator());
  osc.type = "triangle";
  osc.frequency.setValueAtTime(startHz, t0);
  osc.frequency.exponentialRampToValueAtTime(endHz, t0 + dropSec);
  osc.connect(envelopeGain(v, t0, peak, attackSec, decaySec));
  schedule(v, osc, t0, decaySec);
};

const paper = (v: Voice, t0: number) => {
  const { peak, attackSec, decaySec, lowpassHz } = STAMP_SFX.paper;
  const src = track(v, v.ctx.createBufferSource());
  src.buffer = noiseBufferOf(v.ctx);
  const filter = track(v, v.ctx.createBiquadFilter());
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(lowpassHz, t0);
  filter.Q.setValueAtTime(0.7, t0);
  src.connect(filter);
  filter.connect(envelopeGain(v, t0, peak, attackSec, decaySec));
  schedule(v, src, t0, decaySec);
};

const abortVoice = (v: Voice) => {
  for (const src of v.sources) {
    try {
      src.stop();
    } catch {
      // 이미 멈춤
    }
  }
  disconnectAll(v.nodes);
};

const releaseWhenDone = (v: Voice) => {
  let left = v.sources.length;
  for (const src of v.sources) {
    src.onended = () => {
      left -= 1;
      if (left <= 0) disconnectAll(v.nodes);
    };
  }
};

const renderSynth = (v: Voice, volume: number, t0: number) => {
  openVoice(v, STAMP_SFX.masterLevel * volume, t0);
  thump(v, t0);
  body(v, t0);
  punch(v, t0);
  paper(v, t0);
};

/** 녹음 샘플: BufferSource → 게인 → 마스터 버스 */
const renderSample = (v: Voice, buffer: AudioBuffer, volume: number, t0: number) => {
  const src = track(v, v.ctx.createBufferSource());
  src.buffer = buffer;
  const gain = track(v, v.ctx.createGain());
  gain.gain.setValueAtTime(STAMP_SAMPLE_LEVEL * volume, t0);
  src.connect(gain);
  gain.connect(masterOutputOf(v.ctx));
  v.sources.push(src);
  src.start(t0);
  src.stop(t0 + buffer.duration + TAIL_SEC);
};

const sampleBuffer = (deps: StampSfxDeps, ctx: AudioContext): AudioBuffer | null => {
  try {
    const buffer = deps.sample?.buffers()?.[0] ?? null;
    if (!buffer) void deps.sample?.load(ctx);
    return buffer;
  } catch {
    return null;
  }
};

const render = (deps: StampSfxDeps, ctx: AudioContext, volume: number) => {
  const level = Math.min(1, volume);
  const v: Voice = { ctx, bus: masterOutputOf(ctx), nodes: [], sources: [] };
  try {
    const t0 = ctx.currentTime + STAMP_DELAY_SEC;
    const buffer = sampleBuffer(deps, ctx);
    if (buffer) renderSample(v, buffer, level, t0);
    else renderSynth(v, level, t0);
    releaseWhenDone(v);
  } catch {
    abortVoice(v);
  }
};

const isRunning = (ctx: AudioContext | null): ctx is AudioContext => !!ctx && (ctx.state as string) === "running";

const safeGet = (get: (() => AudioContext | null) | undefined): AudioContext | null => {
  try {
    return get?.() ?? null;
  } catch {
    return null;
  }
};

type ContextPick =
  | { kind: "play"; context: AudioContext }
  | { kind: "wake"; context: AudioContext; unlock?: () => void }
  | { kind: "none" };

/** 어느 컨텍스트에 예약할지(또는 무엇을 깨울지) 고른다 */
const pickContext = (deps: StampSfxDeps, pencilOn: boolean): ContextPick => {
  if (pencilOn && deps.getSharedContext) {
    const shared = safeGet(deps.getSharedContext);
    if (!shared) return { kind: "none" };
    return isRunning(shared) ? { kind: "play", context: shared } : { kind: "wake", context: shared, unlock: deps.unlockShared };
  }
  const global = safeGet(deps.getContext);
  if (isRunning(global)) return { kind: "play", context: global };
  const shared = safeGet(deps.getSharedContext);
  if (isRunning(shared)) return { kind: "play", context: shared };
  return global ? { kind: "wake", context: global, unlock: deps.unlock } : { kind: "none" };
};

const wake = (context: AudioContext, unlock?: () => void) => {
  try {
    if (unlock) unlock();
    else void Promise.resolve(context.resume?.()).catch(() => {});
  } catch {
    // 깨우기 실패 — 다음 제스처 때 다시
  }
};

/** 소리를 낼지: 음량이 있어야 하고, 전역 OFF 면 연필 소리를 직접 켰을 때만 */
const shouldSound = ({ pack, volume }: SoundSettings, pencilOn: boolean): boolean =>
  volume > 0 && (pack !== OFF || pencilOn);

export const createStampSfxPlayer = (deps: StampSfxDeps = browserDeps()): ((options?: StampSoundOptions) => void) => {
  return (options = {}) => {
    const pencilOn = options.pencilOn === true;
    const settings = deps.getSettings();
    if (!shouldSound(settings, pencilOn)) return;
    const pick = pickContext(deps, pencilOn);
    if (pick.kind === "none") return;
    if (pick.kind === "wake") {
      const { context } = pick;
      wake(context, pick.unlock);
      // 곧 깨어나면 그때 한 번 낸다. 계속 잠들어 있으면 내지 않는다
      deps.schedule?.(() => {
        if (isRunning(context)) render(deps, context, settings.volume);
      }, STAMP_WAKE_RETRY_MS);
      return;
    }
    render(deps, pick.context, settings.volume);
  };
};

const defaultStampSfx = createStampSfxPlayer();

/** 출석 도장 "쾅!". 필사 카드의 연필 소리 토글 상태를 넘긴다 */
export const playStampSound = (options?: StampSoundOptions): void => {
  defaultStampSfx(options);
};

/** 페이지가 열릴 때(preloadSounds) 도장 샘플을 미리 받아 디코딩해 둔다. SSR 에서는 아무것도 하지 않는다 */
export const preloadStampSound = async (): Promise<void> => {
  if (typeof window === "undefined") return;
  const ctx = getSynthAudioManager().context();
  if (ctx) await stampSample.load(ctx);
};

/** 사용자 제스처(필사 카드 포커스·누름) 때: 도장 샘플을 받아 디코딩해 둔다. 이미 있으면 바로 끝난다 */
export const prepareStampSound = (): Promise<void> => preloadStampSound();
