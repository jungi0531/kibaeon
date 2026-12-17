"use client";

import { useSyncExternalStore } from "react";
import {
  OFF,
  getServerSoundSettings,
  getSoundPack,
  getSoundSettings,
  prepareSound,
  setSoundSettings,
  subscribeSoundSettings,
  toggledPack,
} from "@/lib/sound";

export function SoundToggle() {
  const settings = useSyncExternalStore(subscribeSoundSettings, getSoundSettings, getServerSoundSettings);
  const on = settings.pack !== OFF;
  const label = on ? (getSoundPack(settings.pack)?.label ?? "켜짐") : "꺼짐";

  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        setSoundSettings({ ...settings, pack: toggledPack(settings) });
        prepareSound();
      }}
      className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted transition-colors hover:border-fg hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
    >
      소리 <span className={on ? "font-medium text-fg" : ""}>{label}</span>
    </button>
  );
}
