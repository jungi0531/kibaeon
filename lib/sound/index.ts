import { getSoundPack } from "./packs";
import { getSoundSettings } from "./settings";

export type { SoundPack } from "./types";
export { OFF, SOUND_PACKS, getSoundPack } from "./packs";
export * from "./settings";

/** 현재 설정된 팩으로 키 소리 재생 */
export const playKeySound = (): void => {
  const { pack, volume } = getSoundSettings();
  getSoundPack(pack)?.play(volume);
};

/** 사용자 제스처 시점에 호출해 AudioContext 생성·샘플 로드 */
export const prepareSound = (): void => {
  const { pack } = getSoundSettings();
  void getSoundPack(pack)?.prepare?.();
};
