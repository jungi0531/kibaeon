"use client";

import { useId, useSyncExternalStore } from "react";
import { Keycap } from "@/components/paper/keycap";
import { SpeakerIcon } from "@/components/paper/icons";
import {
  OFF,
  getServerSoundSettings,
  getSoundSettings,
  playKeySound,
  prepareSound,
  setSoundSettings,
  subscribeSoundSettings,
  toggledPack,
  volumePercent,
  withVolumePercent,
} from "@/lib/sound";
import { soundToggleText } from "@/lib/sound/toggle-label";
import { MyRoomSection } from "./section";

/** 키 소리 켜기·끄기 + 음량. 사운드팩 고르기는 팩이 늘어나면 이 칸에 더한다(지금은 숨김) */
export function SoundSection() {
  const settings = useSyncExternalStore(subscribeSoundSettings, getSoundSettings, getServerSoundSettings);
  const on = settings.pack !== OFF;
  const percent = volumePercent(settings);
  const sliderId = useId();
  const preview = () => {
    prepareSound();
    playKeySound();
  };

  return (
    <MyRoomSection id="myroom-sound" title="키 소리" description="버튼을 누르고 타자를 칠 때 나는 소리예요.">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Keycap
          aria-pressed={on}
          onClick={() => {
            setSoundSettings({ ...settings, pack: toggledPack(settings) });
            prepareSound();
          }}
          className={`sm:w-36 ${on ? "" : "text-muted"}`}
        >
          <SpeakerIcon muted={!on} className="h-5 w-5" />
          소리 {soundToggleText(on)}
        </Keycap>

        <div className={`flex flex-1 flex-col gap-1.5 ${on ? "" : "opacity-60"}`}>
          <div className="flex items-baseline justify-between text-sm">
            <label htmlFor={sliderId}>
              음량
            </label>
            <span className="font-mono text-plain-sm font-normal tabular-nums text-muted">{percent}%</span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={100}
            step={5}
            value={percent}
            onChange={(e) => setSoundSettings(withVolumePercent(settings, Number(e.target.value)))}
            onPointerUp={preview}
            onKeyUp={preview}
            className="h-6 w-full cursor-pointer accent-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          />
        </div>
      </div>
    </MyRoomSection>
  );
}
