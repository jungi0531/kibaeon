import { createSamplePack } from "./audio";
import { createMultiSamplePack } from "./multi-sample-pack";
import { sampleUrls } from "./sample-variation";
import { createBrowserSynthDeps } from "./synth-pack";
import { SYNTH_PACK_IDS, SYNTH_PRESETS, type SynthPackId } from "./synth-presets";
import type { SharedAudioContext } from "./shared-context";
import type { SoundPack } from "./types";

/** 다중 샘플 팩 5종이 함께 쓰는 AudioContext 매니저·보이스 풀(컨텍스트 하나, 동시 보이스 MAX_VOICES) */
const synthDeps = createBrowserSynthDeps();

export const RETRO_SAMPLE_URL = "/sounds/retro/vintage_keyboard_sound.wav";
/** 팩마다 원샷 샘플 수 */
const SAMPLES_PER_PACK = 4;

/** 팩별 MIT/CC0·자체 제작 샘플 경로(public/sounds/<id>/01~04.wav, 출처 public/sounds/CREDITS.md) */
export const MULTI_SAMPLE_PACK_URLS: Readonly<Record<SynthPackId, readonly string[]>> = {
  cloud: sampleUrls("cloud", SAMPLES_PER_PACK),
  wood: sampleUrls("wood", SAMPLES_PER_PACK),
  water: sampleUrls("water", SAMPLES_PER_PACK),
  pebble: sampleUrls("pebble", SAMPLES_PER_PACK),
  pencil: sampleUrls("pencil", SAMPLES_PER_PACK),
};

/**
 * 사용 가능한 사운드팩(내 정보 타건음 순서). 첫 번째가 기본값. 새 팩은 여기에 추가한다.
 * - 레트로: 기존 샘플 한 개
 * - 구름·나무·물방울·조약돌·연필: MIT/CC0·자체 제작 샘플 4개를 번갈아 내고, 받기 전·실패 시 합성 소리로 폴백
 */
export const SOUND_PACKS: readonly SoundPack[] = [
  createSamplePack({ id: "retro", label: "레트로", url: RETRO_SAMPLE_URL }),
  ...SYNTH_PACK_IDS.map((id) =>
    createMultiSamplePack({ preset: SYNTH_PRESETS[id], urls: MULTI_SAMPLE_PACK_URLS[id] }, synthDeps),
  ),
];

export const OFF = "off";

export const getSoundPack = (id: string): SoundPack | undefined => SOUND_PACKS.find((p) => p.id === id);

/** 샘플 팩 5종(연필 포함)이 함께 쓰는 그 AudioContext 매니저. 새로 만들지 않고 같은 것을 돌려준다 */
export const getSynthAudioManager = (): SharedAudioContext => synthDeps.audio;
