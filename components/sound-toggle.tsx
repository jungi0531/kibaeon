"use client";

import { useSyncExternalStore } from "react";
import { soundToggleText } from "@/lib/sound/toggle-label";
import { keycapClass } from "@/components/paper/keycap-class";
import { SpeakerIcon } from "@/components/paper/icons";
import {
  OFF,
  getServerSoundSettings,
  getSoundSettings,
  prepareSound,
  setSoundSettings,
  subscribeSoundSettings,
  toggledPack,
} from "@/lib/sound";

export function SoundToggle() {
  const settings = useSyncExternalStore(subscribeSoundSettings, getSoundSettings, getServerSoundSettings);
  const on = settings.pack !== OFF;
  const label = soundToggleText(on);

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`키 소리 ${label}`}
      title={`키 소리 ${label}`}
      onClick={() => {
        setSoundSettings({ ...settings, pack: toggledPack(settings) });
        prepareSound();
      }}
      className={keycapClass("default", "sm", on ? "" : "text-muted")}
    >
      <SpeakerIcon muted={!on} className="h-4 w-4" />
      <span className="hidden text-sm sm:inline">
        소리 <span className={on ? "text-fg" : "font-normal"}>{label}</span>
      </span>
    </button>
  );
}
