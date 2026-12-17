import { createSamplePack } from "./audio";
import type { SoundPack } from "./types";

/** 사용 가능한 사운드팩. 새 팩은 여기에 추가한다. */
export const SOUND_PACKS = [
  createSamplePack({ id: "retro", label: "레트로", url: "/sounds/retro/vintage_keyboard_sound.wav" }),
] as const satisfies readonly SoundPack[];

export const OFF = "off";

export const getSoundPack = (id: string): SoundPack | undefined => SOUND_PACKS.find((p) => p.id === id);
