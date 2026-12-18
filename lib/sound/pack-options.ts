/** 설정 창 팩 고르기(순수 함수). 컴포넌트는 이 결과를 그리기만 한다 */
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

/** 미리듣기는 실제 팩이 골라져 있을 때만 */
export const canPreviewPack = (settings: SoundSettings): boolean =>
  settings.pack !== OFF && getSoundPack(settings.pack) !== undefined;
