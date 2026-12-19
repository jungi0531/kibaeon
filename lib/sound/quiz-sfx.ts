/**
 * 사자성어 단어 퀴즈전 정답 공개 효과음(Web Audio API).
 * 키배온의 따뜻한 키보드 톤에 어울리는 4연음 상승 "뜬-뜬-뜬-뜬!" 사운드.
 * 기존 소리 끄기(OFF) 및 볼륨 설정과 연동한다.
 *
 * - 컨텍스트를 따로 만들지 않고 키 소리 팩의 AudioContext 를 함께 쓴다.
 *   그래서 키캡·입력창 제스처 때 부르는 unlockSounds/prepareSound 가 이 효과음도 깨운다(iOS Safari).
 * - 컨텍스트가 running 이 아니면 예약하지 않고 건너뛴다(깨우기만 시도).
 *   잠든 컨텍스트에 예약해 두면 깨어날 때 밀린 음이 한꺼번에 울리기 때문이다.
 */
import { masterOutputOf } from "./master-bus";
import { OFF, SOUND_PACKS, getSoundPack } from "./packs";
import { getSoundSettings, type SoundSettings } from "./settings";

export type QuizRevealSoundKind = "solved" | "timeout";

export interface QuizSfxDeps {
  /** 함께 쓸 AudioContext(키 소리 팩의 것) */
  getContext: () => AudioContext | null;
  getSettings: () => SoundSettings;
  /** 잠든 컨텍스트 깨우기. 없으면 context.resume() */
  unlock?: () => void;
}

/** 정답: 밝고 경쾌한 4연음 상승 (C5 → D5 → E5 → G5) */
const SOLVED_NOTES_HZ = [523.25, 587.33, 659.25, 783.99] as const;
/** 시간 초과: 빨간 경고 느낌 없는 차분하고 부드러운 4연음 (E4 → F4 → G4 → A4) */
const TIMEOUT_NOTES_HZ = [329.63, 349.23, 392.0, 440.0] as const;

const NOTE_STEP_SEC = 0.085;
const NOTE_DURATION_SEC = 0.16;

const sharedPack = () => getSoundPack(getSoundSettings().pack) ?? SOUND_PACKS[0];

const browserDeps = (): QuizSfxDeps => ({
  getContext: () => (typeof window === "undefined" ? null : (sharedPack().context?.() ?? null)),
  getSettings: getSoundSettings,
  unlock: () => sharedPack().unlock?.(),
});

const disconnectQuietly = (node: AudioNode): void => {
  try {
    node.disconnect();
  } catch {
    // 이미 끊김
  }
};

export const createQuizSfxPlayer = (deps: QuizSfxDeps = browserDeps()): ((kind: QuizRevealSoundKind) => void) => {
  const wake = (context: AudioContext) => {
    try {
      if (deps.unlock) deps.unlock();
      else void Promise.resolve(context.resume?.()).catch(() => {});
    } catch {
      // 깨우기 실패 — 다음 제스처 때 다시 깨운다
    }
  };

  return (kind) => {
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

    const notes = kind === "solved" ? SOLVED_NOTES_HZ : TIMEOUT_NOTES_HZ;
    const baseGain = Math.min(0.35, volume * (kind === "solved" ? 0.32 : 0.2));
    const t0 = context.currentTime + 0.1; // Hold 100ms와 싱크

    notes.forEach((freq, i) => {
      try {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = kind === "solved" ? "triangle" : "sine";
        const start = t0 + i * NOTE_STEP_SEC;
        const peak = i === notes.length - 1 ? baseGain * 1.15 : baseGain;
        const dur = i === notes.length - 1 ? NOTE_DURATION_SEC * 1.4 : NOTE_DURATION_SEC;

        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain).connect(masterOutputOf(context));
        osc.onended = () => {
          disconnectQuietly(osc);
          disconnectQuietly(gain);
        };
        osc.start(start);
        osc.stop(start + dur + 0.02);
      } catch {
        // 오디오 노드 생성 실패 시 무시
      }
    });
  };
};

const defaultQuizSfx = createQuizSfxPlayer();

/** 퀴즈 정답 공개 4연음 효과음 재생 */
export const playQuizRevealSound = (kind: QuizRevealSoundKind): void => {
  defaultQuizSfx(kind);
};
