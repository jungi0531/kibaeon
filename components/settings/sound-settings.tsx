"use client";

import { useId, useSyncExternalStore } from "react";
import { SpeakerIcon } from "@/components/paper/icons";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import {
  OFF,
  canPreviewPack,
  getServerSoundSettings,
  getSoundSettings,
  playKeySound,
  prepareSound,
  previewSoundPack,
  setSoundSettings,
  soundPackOptions,
  subscribeSoundSettings,
  volumePercent,
  withSoundPack,
  withVolumePercent,
} from "@/lib/sound";

/**
 * 타건음 고르기(레트로 + 합성 5종 + 끄기) + 음량 + 미리듣기.
 * - 팩을 고르면 바로 저장하고, 새로 고른 팩 소리만 정확히 한 번 낸다.
 * - 이 칸의 버튼은 .keycap 이 아닌 소리 없는 키캡(.silentkey)이라 루트 KeycapSound 가 소리를 덧내지 않는다
 *   (그렇지 않으면 pointerdown 때 "이전 팩" 소리가 먼저 나고, click 때 새 팩 소리가 또 난다).
 * - 모바일(360px~): 3열 두 줄 + 끄기 한 줄. 데스크톱 설정 창(26rem)도 같은 3열.
 */
export function SoundSettings() {
  const settings = useSyncExternalStore(subscribeSoundSettings, getSoundSettings, getServerSoundSettings);
  const on = settings.pack !== OFF;
  const percent = volumePercent(settings);
  const sliderId = useId();
  const options = soundPackOptions(settings);

  const choose = (id: string) => {
    setSoundSettings(withSoundPack(settings, id));
    previewSoundPack(id);
  };

  const previewVolume = () => {
    prepareSound();
    playKeySound();
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="타건음" className="grid grid-cols-3 gap-x-2 gap-y-1">
        {options.map(({ id, label, selected }) => (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            data-pressed={selected}
            onClick={() => choose(id)}
            className={silentKeycapClass(
              selected ? "primary" : "default",
              "sm",
              `min-w-0 px-1 font-medium whitespace-nowrap ${selected ? "" : "text-muted"}`,
            )}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={!on}
          data-pressed={!on}
          onClick={() => setSoundSettings({ ...settings, pack: OFF })}
          className={silentKeycapClass(!on ? "primary" : "default", "sm", `col-span-3 font-medium ${on ? "text-muted" : ""}`)}
        >
          <SpeakerIcon muted className="h-5 w-5" />
          끄기
        </button>
      </div>

      <div className={`flex flex-col gap-1.5 ${on ? "" : "opacity-60"}`}>
        <div className="flex items-baseline justify-between text-sm">
          <label htmlFor={sliderId} className="font-medium">
            음량
          </label>
          <span className="font-mono tabular-nums text-muted">{percent}%</span>
        </div>
        <div className="flex items-center gap-3">
          <input
            id={sliderId}
            type="range"
            min={0}
            max={100}
            step={5}
            value={percent}
            onChange={(e) => setSoundSettings(withVolumePercent(settings, Number(e.target.value)))}
            onPointerUp={previewVolume}
            onKeyUp={previewVolume}
            className="h-6 min-w-0 flex-1 cursor-pointer accent-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          />
          <button
            type="button"
            disabled={!canPreviewPack(settings)}
            onClick={() => previewSoundPack(settings.pack)}
            className={silentKeycapClass("default", "sm", "shrink-0 font-medium")}
          >
            <SpeakerIcon className="h-5 w-5" />
            미리듣기
          </button>
        </div>
      </div>
    </div>
  );
}
