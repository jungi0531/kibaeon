"use client";

import { useId, useSyncExternalStore } from "react";
import { SpeakerIcon } from "@/components/paper/icons";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import { soundToggleText } from "@/lib/sound/toggle-label";
import { settingsHeadingId } from "@/lib/settings/sections";
import {
  OFF,
  canPreviewSound,
  getLastSoundPack,
  getServerSoundSettings,
  getSoundSettings,
  playKeySound,
  prepareSound,
  setSoundSettings,
  subscribeSoundSettings,
  toggleSoundSettings,
  volumePercent,
  withVolumePercent,
} from "@/lib/sound";

/**
 * 설정 창 소리 칸: 켜기/끄기 토글 + 음량. 타건음 고르기·미리듣기는 내 정보(/me)의 타건음 칸에 있다.
 * - 껐다 다시 켜면 내 정보에서 골라 둔 직전 타건음으로 돌아간다(getLastSoundPack).
 * - 토글은 소리 없는 키캡(.silentkey)이라 루트 KeycapSound 가 끄는 순간 소리를 덧내지 않는다.
 * - 음량 슬라이더를 놓으면(pointerup/keyup) 켜져 있고 0% 가 아닐 때 지금 팩으로 짧은 확인음을 낸다.
 */
export function SoundSettings() {
  const settings = useSyncExternalStore(subscribeSoundSettings, getSoundSettings, getServerSoundSettings);
  const on = settings.pack !== OFF;
  const percent = volumePercent(settings);
  const sliderId = useId();

  const toggle = () => setSoundSettings(toggleSoundSettings(settings, getLastSoundPack()));

  const confirmVolume = () => {
    const latest = getSoundSettings();
    if (!canPreviewSound(latest)) return;
    prepareSound();
    playKeySound();
  };

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={settingsHeadingId("sound")}
        data-pressed={on}
        onClick={toggle}
        className={silentKeycapClass(on ? "primary" : "default", "sm", `w-full justify-between font-medium ${on ? "" : "text-muted"}`)}
      >
        <span className="flex items-center gap-2">
          <SpeakerIcon muted={!on} className="h-5 w-5" />
          타자·버튼 소리
        </span>
        <span className="font-mono">{soundToggleText(on)}</span>
      </button>

      <div className={`flex flex-col gap-1.5 ${on ? "" : "opacity-60"}`}>
        <div className="flex items-baseline justify-between text-sm">
          <label htmlFor={sliderId} className="font-medium">
            음량
          </label>
          <span className="font-mono tabular-nums text-muted">{percent}%</span>
        </div>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={100}
          step={5}
          value={percent}
          onChange={(e) => setSoundSettings(withVolumePercent(settings, Number(e.target.value)))}
          onPointerUp={confirmVolume}
          onKeyUp={confirmVolume}
          className="h-6 w-full min-w-0 cursor-pointer accent-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
        />
      </div>
    </div>
  );
}
