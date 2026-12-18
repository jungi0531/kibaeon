/**
 * 합성 타건음 프리셋(데이터). Web Audio 엔진(synth-pack)과 오프라인 렌더러(synth-render)가 같은 수치를 쓴다.
 * 그래서 단위 테스트에서 실제로 렌더해 피크·RMS·귀 피로 대역(2.5~5kHz) 비중을 검증할 수 있다.
 *
 * 공통 원칙 — 오래 쳐도 귀가 피로하지 않게
 * - 음원은 모두 사인파(배음이 없어 거칠지 않다) + 필터로 걸러 낸 짧은 노이즈.
 * - 2.5~5kHz(귀가 가장 예민한 대역)를 마스터 로우패스로 눌러 둔다.
 * - 엔벨로프는 0 이 아닌 바닥값 → 짧은 선형 어택 → 지수 감쇠(클릭 노이즈 없음).
 * - 길이는 65~82ms 로 짧게: 빠른 연타에도 소리가 뭉개지지 않는다.
 * - 체감 음량: 볼륨 1 기준 피크 0.65~0.85, 활성 구간 RMS -18 ~ -14 dBFS.
 *   레트로 WAV(피크 -1.2 dBFS, 유효 RMS 약 -23.9 dBFS / 300ms)와 바꿔 들어도 볼륨이 튀지 않게 맞췄다.
 */

/** 사인파 레이어: 시작 → 끝 주파수로 지수 스윕, 엔벨로프로 감쇠 */
export interface ToneLayer {
  startHz: number;
  endHz: number;
  /** 스윕 길이(시작 시각부터) */
  sweepSec: number;
  attackSec: number;
  /** 시작 시각부터 감쇠 끝(바닥값)까지 */
  decaySec: number;
  /** 엔벨로프 최고점(마스터 게인 전) */
  level: number;
  /** 레이어 로우패스(없으면 바로 마스터로) */
  lowpassHz?: number;
}

/** 필터 노이즈 레이어 */
export interface NoiseLayer {
  filter: "lowpass" | "bandpass";
  hz: number;
  /** 밴드패스 Q(선형). 로우패스는 LOWPASS_Q_DB 를 쓴다 */
  q?: number;
  attackSec: number;
  /** 어택 끝에서 최고점을 붙잡는 시간(선택). 긋는 소리처럼 결이 이어지고 피크가 고르게 된다 */
  holdSec?: number;
  decaySec: number;
  level: number;
}

/** 매 타건 미세 변주 폭(비율). 0.03 이면 ±3% */
export interface SynthVariation {
  pitch: number;
  cutoff: number;
  gain: number;
  /** 음계 변주: 타건마다 이 중 하나를 피치 배율로 고른다 */
  scale?: readonly number[];
}

/** 한 번의 타건을 그리는 데 필요한 값(변주가 적용된 결과) */
export interface SynthVoice {
  durationSec: number;
  masterGain: number;
  masterLowpassHz: number;
  tones: readonly ToneLayer[];
  noises: readonly NoiseLayer[];
}

export interface SynthPreset extends SynthVoice {
  id: string;
  label: string;
  variation: SynthVariation;
}

/** 엔벨로프 바닥값: 0 에서 시작·끝내지 않아 클릭이 없고 지수 램프를 쓸 수 있다 */
export const SILENCE = 0.0001;
/** 로우패스 공진(Web Audio 는 lowpass Q 를 dB 로 본다). 0dB = 공진 없이 부드럽게 */
export const LOWPASS_Q_DB = 0;
/** 음원 stop 을 감쇠 끝보다 조금 뒤로: 꼬리가 잘리지 않게 */
export const TAIL_SEC = 0.02;

const VARIATION = { cutoff: 0.08, gain: 0.05 } as const;

/** 온음 아래 · 제자리 · 온음 위 */
const WHOLE_TONE_SCALE = [2 ** (-2 / 12), 1, 2 ** (2 / 12)] as const;

/** 구름: 폭신한 저음 댐핑(저소음 리니어/무접점 감성). 고역이 거의 없다 */
const cloud: SynthPreset = {
  id: "cloud",
  label: "구름",
  durationSec: 0.065,
  masterGain: 0.87,
  masterLowpassHz: 1200,
  variation: { pitch: 0.03, ...VARIATION },
  tones: [{ startHz: 165, endHz: 72, sweepSec: 0.038, attackSec: 0.004, decaySec: 0.062, level: 1, lowpassHz: 480 }],
  noises: [{ filter: "lowpass", hz: 520, attackSec: 0.002, decaySec: 0.028, level: 0.5 }],
};

/** 나무: 따뜻한 원목 우드블록/마림바 */
const wood: SynthPreset = {
  id: "wood",
  label: "나무",
  durationSec: 0.075,
  masterGain: 0.74,
  masterLowpassHz: 2200,
  variation: { pitch: 0.03, ...VARIATION },
  tones: [
    { startHz: 410, endHz: 360, sweepSec: 0.012, attackSec: 0.002, decaySec: 0.068, level: 1 },
    { startHz: 370 * 2.75, endHz: 370 * 2.75, sweepSec: 0.01, attackSec: 0.001, decaySec: 0.026, level: 0.3 },
  ],
  noises: [{ filter: "bandpass", hz: 900, q: 1.8, attackSec: 0.001, decaySec: 0.01, level: 0.45 }],
};

/** 물방울: 상향 피치 글라이드 + 은은한 물결 노이즈. 음계 변주로 연타가 맑게 흐른다 */
const water: SynthPreset = {
  id: "water",
  label: "물방울",
  durationSec: 0.082,
  masterGain: 0.8,
  masterLowpassHz: 2400,
  variation: { pitch: 0.025, ...VARIATION, scale: WHOLE_TONE_SCALE },
  tones: [{ startHz: 520, endHz: 1080, sweepSec: 0.058, attackSec: 0.003, decaySec: 0.078, level: 1 }],
  noises: [{ filter: "bandpass", hz: 1100, q: 1.2, attackSec: 0.002, decaySec: 0.018, level: 0.3 }],
};

/** 조약돌: 커스텀 기계식 Thocky/Creamy "도각" — 하우징 + PBT 키캡 + 스템 */
const pebble: SynthPreset = {
  id: "pebble",
  label: "조약돌",
  durationSec: 0.068,
  masterGain: 0.7,
  masterLowpassHz: 2800,
  variation: { pitch: 0.035, ...VARIATION },
  tones: [
    { startHz: 245, endHz: 115, sweepSec: 0.058, attackSec: 0.003, decaySec: 0.064, level: 1, lowpassHz: 650 },
    { startHz: 820, endHz: 820, sweepSec: 0.01, attackSec: 0.001, decaySec: 0.022, level: 0.35 },
  ],
  noises: [
    { filter: "bandpass", hz: 920, q: 2.2, attackSec: 0.001, decaySec: 0.018, level: 0.6 },
    { filter: "bandpass", hz: 1750, q: 1.5, attackSec: 0.0005, decaySec: 0.007, level: 0.3 },
  ],
};

/**
 * 연필: 종이 위 흑연이 짧게 "사각" 긋는 소리(오늘의 필사와도 어울리게)
 * - 흑연: 1350Hz 중심 넓은 밴드패스 노이즈(Q 0.6) + 1900Hz 짧은 결. 5~7ms 부드러운 어택이라 "딱" 하지 않는다.
 *   어택 뒤 30ms 를 붙잡아(hold) 한 획을 긋는 결을 만든다. 노이즈 피크가 타건마다 덜 들쭉날쭉해진다.
 * - 종이 마찰 바디: 380Hz 로우패스 노이즈로 따뜻한 중저역 결을 은은하게(150~500Hz 비중 약 10%).
 * - 톡: 연필 끝이 종이에 닿는 아주 작은 사인(피치 변주가 들리게 하는 몫). 흑연보다 훨씬 작다.
 * - 마스터 로우패스 2200Hz 로 2.5~5kHz 치찰음을 눌러 둔다(비중 약 8%).
 * - 측정(볼륨 1): 피크 약 0.79(노이즈 결 40가지 0.56~0.83), 활성 RMS 약 -15.4 dBFS, 300ms 환산 약 -21.6 dBFS.
 *   노이즈는 사인보다 크레스트가 커서, 피크를 0.55~0.85 에 두면 RMS 는 레트로와 같은 창(-25 ~ -20) 위쪽에 온다.
 */
const pencil: SynthPreset = {
  id: "pencil",
  label: "연필",
  durationSec: 0.072,
  masterGain: 1.28,
  masterLowpassHz: 2200,
  variation: { pitch: 0.03, ...VARIATION },
  tones: [{ startHz: 300, endHz: 220, sweepSec: 0.03, attackSec: 0.005, decaySec: 0.045, level: 0.2, lowpassHz: 600 }],
  noises: [
    { filter: "bandpass", hz: 1350, q: 0.6, attackSec: 0.007, holdSec: 0.03, decaySec: 0.07, level: 1 },
    { filter: "bandpass", hz: 1900, q: 1.6, attackSec: 0.005, holdSec: 0.015, decaySec: 0.04, level: 0.4 },
    { filter: "lowpass", hz: 380, attackSec: 0.006, holdSec: 0.015, decaySec: 0.055, level: 0.5 },
  ],
};

export const SYNTH_PRESETS = { cloud, wood, water, pebble, pencil } as const satisfies Record<string, SynthPreset>;

export type SynthPackId = keyof typeof SYNTH_PRESETS;

/** 설정 창에 보이는 순서 */
export const SYNTH_PACK_IDS: readonly SynthPackId[] = ["cloud", "wood", "water", "pebble", "pencil"];
