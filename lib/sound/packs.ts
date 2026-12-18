import { createSamplePack } from "./audio";
import { createBrowserSynthDeps, createSynthPack } from "./synth-pack";
import { SYNTH_PACK_IDS, SYNTH_PRESETS } from "./synth-presets";
import type { SharedAudioContext } from "./shared-context";
import type { SoundPack } from "./types";

/** 합성 팩 5종이 함께 쓰는 AudioContext 매니저·보이스 풀(컨텍스트 하나, 동시 보이스 MAX_VOICES) */
const synthDeps = createBrowserSynthDeps();

/** 사용 가능한 사운드팩(설정 창 순서). 첫 번째가 기본값. 새 팩은 여기에 추가한다. */
export const SOUND_PACKS: readonly SoundPack[] = [
  createSamplePack({ id: "retro", label: "레트로", url: "/sounds/retro/vintage_keyboard_sound.wav" }),
  ...SYNTH_PACK_IDS.map((id) => createSynthPack(SYNTH_PRESETS[id], synthDeps)),
];

export const OFF = "off";

export const getSoundPack = (id: string): SoundPack | undefined => SOUND_PACKS.find((p) => p.id === id);

/** 합성 팩 5종(연필 포함)이 함께 쓰는 그 AudioContext 매니저. 새로 만들지 않고 같은 것을 돌려준다 */
export const getSynthAudioManager = (): SharedAudioContext => synthDeps.audio;
