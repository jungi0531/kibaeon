/** 내 정보 타건음 고르기(순수 함수). 컴포넌트는 이 결과를 그리기만 한다 */
import { OFF, SOUND_PACKS, getSoundPack } from "./packs";
import type { SoundSettings } from "./settings";

export interface SoundPackOption {
  id: string;
  label: string;
  selected: boolean;
}

/** 팩 목록(설정 순서) + 현재 팩만 선택. 꺼져 있으면 아무것도 선택되지 않는다 */
export const soundPackOptions = (settings: SoundSettings): SoundPackOption[] =>
  SOUND_PACKS.map((p) => ({ id: p.id, label: p.label, selected: p.id === settings.pack }));

/** 팩을 고른다(음량은 그대로, 꺼져 있었으면 켠다). 모르는 id 나 off 면 그대로 돌려준다 */
export const withSoundPack = (settings: SoundSettings, id: string): SoundSettings =>
  id === OFF || !getSoundPack(id) ? settings : { ...settings, pack: id };

/** 실제 팩이 골라져 있는지(꺼짐·모르는 팩이 아님) */
export const canPreviewPack = (settings: SoundSettings): boolean =>
  settings.pack !== OFF && getSoundPack(settings.pack) !== undefined;

/** 미리듣기·확인음: 팩이 켜져 있고 음량이 0 보다 클 때만 */
export const canPreviewSound = (settings: SoundSettings): boolean => canPreviewPack(settings) && settings.volume > 0;

/** 팩을 고를 때 한 번 들려줄지: 고르면 켜지므로 음량만 본다 */
export const shouldPreviewOnChoose = (settings: SoundSettings): boolean => settings.volume > 0;

export type SoundPackStatus = "off" | "muted" | "ready";

/** 상태 안내용: 꺼짐이 0% 보다 먼저 */
export const soundPackStatus = (settings: SoundSettings): SoundPackStatus => {
  if (settings.pack === OFF) return "off";
  return settings.volume > 0 ? "ready" : "muted";
};

const STATUS_TEXT: Record<SoundPackStatus, string | null> = {
  off: "소리가 꺼져 있어요. 타건음을 고르면 바로 켜져요.",
  muted: "설정에서 음량을 올리면 미리들을 수 있어요.",
  ready: null,
};

export const soundStatusText = (status: SoundPackStatus): string | null => STATUS_TEXT[status];
