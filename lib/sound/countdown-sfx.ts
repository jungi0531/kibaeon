/**
 * 게임 시작 카운트다운 효과음(Web Audio API): 3 · 2 · 1 · 시작!
 * 맞대결·배터리 쟁탈전·단어 퀴즈전이 함께 쓴다. 소리 끄기(OFF)·볼륨 설정과 연동한다.
 *
 * 왜 Web Audio 로 합성하나
 * - 샘플 파일 없이(새 사운드 자산 금지) 음정·길이·볼륨을 코드로 세밀하게 다듬을 수 있고,
 *   키 소리와 같은 AudioContext 에 정확한 시각으로 예약할 수 있어 화면 숫자와 어긋나지 않는다.
 *
 * 음색 — "책상 위 나무 블록을 마림바 채로 톡" 치는 느낌
 * - 몸통: triangle(사인보다 따뜻하고 사각파보다 부드럽다). 시작 순간 반음쯤 위에서 25ms 안에 제 음으로
 *   내려앉는 피치 엔벨로프로 "톡" 하는 탄력을 준다.
 * - 배음: 4배(두 옥타브 위) sine. 마림바 음판이 기본음의 4배 배음으로 조율되는 데서 따왔다. 몸통보다 빨리 사라져
 *   어택에만 맑은 결을 남긴다.
 * - 어택 펀치: 12ms 짜리 노이즈 버스트를 bandpass(약 2.4kHz)로 걸러 "딱" 하는 나무 질감만 살짝 섞는다.
 * - 버스: 효과음마다 마스터 게인 → 로우패스로 모아 거친 고역(triangle 의 날카로운 홀수 배음, 노이즈)을 둥글린다.
 *
 * 음계 — 퀴즈 효과음(정답 C5 D5 E5 G5, 시간 초과 E4 F4 G4 A4)과 같은 C 장조 안에서 고른다.
 * - 3 → 2 → 1 = G4(392) → A4(440) → B4(493.88): 한 음씩 올라가며 긴장을 쌓는다.
 *   B4 는 C 장조의 이끎음이라 "곧 풀린다"는 기대를 만든다.
 * - 시작! = C5(523.25) · E5(659.25) · G5(783.99) 를 40ms 간격으로 펼친 C 장조 화음 + C6 반짝임.
 *   이끎음 B4 가 반음 위 C5 로 해결되며 "출발!" 하고 터진다. 퀴즈 정답음(C5 로 시작)과도 이어진다.
 *
 * 길이 — 틱 ~0.17초(마지막 1 은 살짝 길고 크게), 시작! ~0.34초. 타자 입력을 방해하지 않게 짧게 끝낸다.
 *
 * 공유·안전
 * - 컨텍스트를 따로 만들지 않고 키 소리 팩의 AudioContext 를 함께 쓴다(quiz-sfx 와 같다).
 *   그래서 키캡·키 입력 제스처 때 부르는 unlockSounds/prepareSound 가 이 효과음도 깨운다(iOS Safari).
 * - 컨텍스트가 running 이 아니면 예약하지 않고 깨우기만 한다. 잠든 컨텍스트에 예약하면 깨어날 때
 *   밀린 숫자가 한꺼번에 울리기 때문이다.
 * - 모든 음원은 stop 을 예약하고, 마지막 음원이 끝나면(onended) 이 효과음이 만든 노드를 전부 disconnect 한다.
 * - SSR·Web Audio 미지원·부분 지원 브라우저에서는 예외 없이 조용히 넘어간다.
 */
import { masterOutputOf } from "./master-bus";
import { OFF, SOUND_PACKS, getSoundPack } from "./packs";
import { getSoundSettings, type SoundSettings } from "./settings";
import type { CountdownCue } from "./countdown-cue";

export interface CountdownSfxDeps {
  /** 함께 쓸 AudioContext(키 소리 팩의 것) */
  getContext: () => AudioContext | null;
  getSettings: () => SoundSettings;
  /** 잠든 컨텍스트 깨우기. 없으면 context.resume() */
  unlock?: () => void;
}

/** 3·2·1 틱 음정(Hz): G4 → A4 → B4 */
export const COUNTDOWN_TICK_HZ: Record<1 | 2 | 3, number> = { 3: 392.0, 2: 440.0, 1: 493.88 };
/** 시작! 화음(Hz): C5 · E5 · G5 */
export const COUNTDOWN_GO_CHORD_HZ = [523.25, 659.25, 783.99] as const;
/** 시작! 반짝임(Hz): C6 */
const GO_SPARKLE_HZ = 1046.5;

/** 엔벨로프의 바닥값. 0 에서 시작·끝내지 않아 클릭이 나지 않고 지수 램프도 쓸 수 있다 */
const SILENCE = 0.0001;
/** 예약 여유: 지금 바로(과거 시각) 예약하면 어택이 잘려 클릭이 날 수 있다 */
const LOOKAHEAD_SEC = 0.01;
/** 음원 stop 을 엔벨로프 끝보다 조금 뒤로 두어 꼬리가 잘리지 않게 */
const TAIL_SEC = 0.02;

/** 마스터 레벨(설정 볼륨 1 기준). 타건음(볼륨 그대로)·퀴즈 공개음(볼륨×0.32)과 비슷하게 들리도록 맞췄다 */
const TICK_LEVEL = 0.34;
const GO_LEVEL = 0.3;
/** 마지막 1 은 살짝 강조 */
const LAST_TICK_ACCENT = 1.15;

const TICK = {
  /** 몸통 감쇠 길이 */
  bodySec: 0.15,
  /** 마지막 1 의 몸통 감쇠 길이 */
  lastBodySec: 0.19,
  attackSec: 0.004,
  /** 피치 엔벨로프: 이만큼 위(약 반음)에서 시작해 pitchSec 안에 제 음으로 */
  pitchLift: 1.06,
  pitchSec: 0.025,
  overtoneRatio: 4,
  overtoneLevel: 0.18,
  overtoneSec: 0.06,
  clickLevel: 0.32,
  clickSec: 0.012,
  clickHz: 2400,
  lowpassHz: 4200,
} as const;

const GO = {
  /** 화음 음 사이 간격(아르페지오) */
  strumSec: 0.04,
  noteSec: 0.26,
  attackSec: 0.006,
  pitchLift: 1.02,
  pitchSec: 0.02,
  noteLevel: 0.62,
  sparkleDelaySec: 0.08,
  sparkleSec: 0.22,
  sparkleLevel: 0.14,
  clickLevel: 0.2,
  clickSec: 0.01,
  clickHz: 3000,
  lowpassHz: 6000,
} as const;

const NOISE_SEC = 0.03;

const sharedPack = () => getSoundPack(getSoundSettings().pack) ?? SOUND_PACKS[0];

const browserDeps = (): CountdownSfxDeps => ({
  getContext: () => (typeof window === "undefined" ? null : (sharedPack().context?.() ?? null)),
  getSettings: getSoundSettings,
  unlock: () => sharedPack().unlock?.(),
});

/** 한 번의 효과음이 만든 노드 묶음. 마지막 음원이 끝나면 전부 끊는다 */
interface Voice {
  ctx: AudioContext;
  bus: AudioNode;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
}

const disconnectAll = (nodes: readonly AudioNode[]) => {
  for (const n of nodes) {
    try {
      n.disconnect();
    } catch {
      // 이미 끊김
    }
  }
};

const track = <T extends AudioNode>(v: Voice, node: T): T => {
  v.nodes.push(node);
  return node;
};

/** 0 이 아닌 바닥값 → 짧은 선형 어택 → 지수 감쇠 */
const envelope = (gain: GainNode, start: number, peak: number, attackSec: number, decaySec: number) => {
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.linearRampToValueAtTime(peak, start + attackSec);
  gain.gain.exponentialRampToValueAtTime(SILENCE, start + decaySec);
};

interface ToneSpec {
  type: OscillatorType;
  hz: number;
  start: number;
  peak: number;
  attackSec: number;
  decaySec: number;
  /** 시작 피치 배율(1 이면 피치 엔벨로프 없음) */
  pitchLift?: number;
  pitchSec?: number;
}

const tone = (v: Voice, spec: ToneSpec) => {
  const osc = track(v, v.ctx.createOscillator());
  const gain = track(v, v.ctx.createGain());
  osc.type = spec.type;
  const lift = spec.pitchLift ?? 1;
  osc.frequency.setValueAtTime(spec.hz * lift, spec.start);
  if (lift !== 1) osc.frequency.exponentialRampToValueAtTime(spec.hz, spec.start + (spec.pitchSec ?? 0.02));
  envelope(gain, spec.start, spec.peak, spec.attackSec, spec.decaySec);
  osc.connect(gain);
  gain.connect(v.bus);
  v.sources.push(osc);
  osc.start(spec.start);
  osc.stop(spec.start + spec.decaySec + TAIL_SEC);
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

/** 대역 제한 노이즈 버스트: 나무를 "딱" 치는 어택 질감 */
const click = (v: Voice, start: number, peak: number, durSec: number, hz: number) => {
  const src = track(v, v.ctx.createBufferSource());
  src.buffer = noiseBufferOf(v.ctx);
  const band = track(v, v.ctx.createBiquadFilter());
  band.type = "bandpass";
  band.frequency.setValueAtTime(hz, start);
  band.Q.setValueAtTime(1.2, start);
  const gain = track(v, v.ctx.createGain());
  envelope(gain, start, peak, 0.001, durSec);
  src.connect(band);
  band.connect(gain);
  gain.connect(v.bus);
  v.sources.push(src);
  src.start(start);
  src.stop(start + durSec + TAIL_SEC);
};

/**
 * 마스터 게인 → 로우패스 → 출력. 효과음마다 하나.
 * 노드는 만드는 즉시 v.nodes 에 기록한다: 중간에 예외가 나도 render 가 지금까지 만든 것을 모두 정리할 수 있게.
 */
const openVoice = (v: Voice, level: number, lowpassHz: number, at: number) => {
  const master = track(v, v.ctx.createGain());
  v.bus = master;
  master.gain.setValueAtTime(level, at);
  const lowpass = track(v, v.ctx.createBiquadFilter());
  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(lowpassHz, at);
  lowpass.Q.setValueAtTime(0.5, at);
  master.connect(lowpass);
  lowpass.connect(masterOutputOf(v.ctx));
};

/** 실패한 효과음 정리: 이미 예약한 음원을 멈추고 만든 노드를 전부 끊는다 */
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

/** 마지막 음원이 끝나면 이 효과음의 노드를 모두 끊는다 */
const releaseWhenDone = (v: Voice) => {
  let left = v.sources.length;
  for (const src of v.sources) {
    src.onended = () => {
      left -= 1;
      if (left <= 0) disconnectAll(v.nodes);
    };
  }
};

const tick = (v: Voice, cue: 1 | 2 | 3, t0: number) => {
  const hz = COUNTDOWN_TICK_HZ[cue];
  const last = cue === 1;
  const accent = last ? LAST_TICK_ACCENT : 1;
  const bodySec = last ? TICK.lastBodySec : TICK.bodySec;
  tone(v, { type: "triangle", hz, start: t0, peak: accent, attackSec: TICK.attackSec, decaySec: bodySec, pitchLift: TICK.pitchLift, pitchSec: TICK.pitchSec });
  tone(v, { type: "sine", hz: hz * TICK.overtoneRatio, start: t0, peak: TICK.overtoneLevel * accent, attackSec: 0.002, decaySec: TICK.overtoneSec });
  click(v, t0, TICK.clickLevel * accent, TICK.clickSec, TICK.clickHz);
};

const go = (v: Voice, t0: number) => {
  click(v, t0, GO.clickLevel, GO.clickSec, GO.clickHz);
  COUNTDOWN_GO_CHORD_HZ.forEach((hz, i) => {
    const start = t0 + i * GO.strumSec;
    // 위 음일수록 조금 짧게: 화음이 함께 사라져 끝이 깔끔하다
    const decaySec = GO.noteSec - i * GO.strumSec * 0.5;
    tone(v, { type: "triangle", hz, start, peak: GO.noteLevel, attackSec: GO.attackSec, decaySec, pitchLift: GO.pitchLift, pitchSec: GO.pitchSec });
  });
  tone(v, { type: "sine", hz: GO_SPARKLE_HZ, start: t0 + GO.sparkleDelaySec, peak: GO.sparkleLevel, attackSec: 0.004, decaySec: GO.sparkleSec });
};

const render = (ctx: AudioContext, cue: CountdownCue, volume: number) => {
  const t0 = ctx.currentTime + LOOKAHEAD_SEC;
  const isGo = cue === "go";
  const level = Math.min(1, volume) * (isGo ? GO_LEVEL : TICK_LEVEL);
  // bus 는 openVoice 가 마스터 게인으로 바꿔 끼운다(그 전에 실패하면 쓰이지 않는다)
  const v: Voice = { ctx, bus: masterOutputOf(ctx), nodes: [], sources: [] };
  try {
    openVoice(v, level, isGo ? GO.lowpassHz : TICK.lowpassHz, t0);
    if (isGo) go(v, t0);
    else tick(v, cue, t0);
    releaseWhenDone(v);
  } catch {
    // 일부 노드를 못 만들었다(부분 지원 브라우저): 마스터 게인을 포함해 지금까지 만든 것을 모두 정리한다
    abortVoice(v);
  }
};

export const createCountdownSfxPlayer = (deps: CountdownSfxDeps = browserDeps()): ((cue: CountdownCue) => void) => {
  const wake = (context: AudioContext) => {
    try {
      if (deps.unlock) deps.unlock();
      else void Promise.resolve(context.resume?.()).catch(() => {});
    } catch {
      // 깨우기 실패 — 다음 제스처 때 다시 깨운다
    }
  };

  return (cue) => {
    const { pack, volume } = deps.getSettings();
    if (pack === OFF || !(volume > 0)) return;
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
    try {
      render(context, cue, volume);
    } catch {
      // 오디오 노드 생성 실패 — 무시
    }
  };
};

const defaultCountdownSfx = createCountdownSfxPlayer();

/** 게임 시작 카운트다운 효과음 재생: 3·2·1 틱, "go" 는 시작! 화음 */
export const playCountdownSound = (cue: CountdownCue): void => {
  defaultCountdownSfx(cue);
};
