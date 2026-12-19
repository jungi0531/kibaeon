import { SOUND_PACKS, getSoundPack } from "./packs";
import { getSoundSettings } from "./settings";
import { preloadStampSound } from "./stamp-sfx";

export type { SoundPack } from "./types";
export { OFF, SOUND_PACKS, getSoundPack } from "./packs";
export * from "./settings";
export {
  canPreviewPack,
  canPreviewSound,
  shouldPreviewOnChoose,
  soundPackOptions,
  soundPackStatus,
  soundStatusText,
  withSoundPack,
  type SoundPackOption,
  type SoundPackStatus,
} from "./pack-options";
export { playQuizRevealSound, type QuizRevealSoundKind } from "./quiz-sfx";
export { playCountdownSound } from "./countdown-sfx";
export { playStampSound, preloadStampSound, prepareStampSound } from "./stamp-sfx";
export { playWallSound, type WallSoundKind } from "./wall-sfx";
export {
  INITIAL_COUNTDOWN_CUE_STATE,
  stepCountdownCue,
  type CountdownCue,
  type CountdownCueState,
  type CountdownKey,
  type CountdownSnapshot,
  type CountdownStage,
} from "./countdown-cue";
export {
  batteryCountdownSnapshot,
  createCountdownCueTracker,
  duelCountdownSnapshot,
  quizCountdownSnapshot,
  type CountdownCueTracker,
} from "./countdown-track";

/** 현재 설정된 팩으로 키 소리 재생 */
export const playKeySound = (): void => {
  const { pack, volume } = getSoundSettings();
  getSoundPack(pack)?.play(volume);
};

/**
 * 내 정보 타건음 미리듣기: 지정한 팩 소리를 현재 음량으로 정확히 한 번 낸다.
 * 저장소에서 다시 읽지 않고 id 로 바로 고르므로, 방금 고른 팩 소리가 난다(이전 팩 소리 없음).
 */
export const previewSoundPack = (id: string): void => {
  const pack = getSoundPack(id);
  if (!pack) return;
  const { volume } = getSoundSettings();
  void pack.prepare?.();
  pack.play(volume);
};

/** 사용자 제스처 시점에 호출해 AudioContext 생성·샘플 로드 */
export const prepareSound = (): void => {
  const { pack } = getSoundSettings();
  void getSoundPack(pack)?.prepare?.();
};

/** 페이지가 열릴 때 호출: 모든 팩의 소리와 출석 도장 샘플을 미리 받아 디코딩해 둔다 */
export const preloadSounds = (): void => {
  for (const pack of SOUND_PACKS) void pack.preload?.();
  void preloadStampSound();
};

/** 사용자 동작이나 탭 복귀 때: 잠든 오디오를 깨운다 */
export const unlockSounds = (): void => {
  for (const pack of SOUND_PACKS) pack.unlock?.();
};
