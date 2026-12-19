"use client";

/**
 * 필사 카드 소리. 전역 소리 설정(localStorage)은 읽기만 하고 바꾸지 않는다.
 * 고르는 규칙은 lib/daily/transcription.ts 의 typingSoundChoice.
 */
import { PENCIL_PACK_ID, typingSoundChoice } from "@/lib/daily/transcription";
import { getSoundPack, getSoundSettings, playKeySound, prepareSound, prepareStampSound } from "@/lib/sound";

/** 한 글자 칠 때: 연필 소리를 켰으면 연필 팩, 아니면 지금 전역 팩 */
export const playTypingSound = (pencilOn: boolean): void => {
  const choice = typingSoundChoice(pencilOn, getSoundSettings());
  if (choice.kind === "global") playKeySound();
  else if (choice.kind === "pack") getSoundPack(choice.packId)?.play(choice.volume);
};

/** 포커스·누름(사용자 제스처) 때 오디오 준비. 완료 도장 "쾅!" 샘플도 함께 받아 둔다 */
export const prepareTypingSound = (pencilOn: boolean): void => {
  if (pencilOn) void getSoundPack(PENCIL_PACK_ID)?.prepare?.();
  else prepareSound();
  void prepareStampSound();
};
