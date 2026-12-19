"use client";

import { useSyncExternalStore } from "react";
import { SpeakerIcon } from "@/components/paper/icons";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import {
  canPreviewSound,
  getServerSoundSettings,
  getSoundSettings,
  previewSoundPack,
  setSoundSettings,
  shouldPreviewOnChoose,
  soundPackOptions,
  soundPackStatus,
  soundStatusText,
  subscribeSoundSettings,
  withSoundPack,
  type SoundSettings,
} from "@/lib/sound";
import { MyRoomSection } from "./section";

/**
 * 내 정보 꾸미기 탭의 타건음 칸: 6종 타건음(모바일 3×2, 데스크톱 6열 한 줄) + 미리듣기.
 * 소리 켜기/끄기·음량은 헤더 "설정" 창에 있다.
 * - 꺼져 있어도 하나를 고르면 그 팩으로 켜지고, 음량이 0 보다 크면 한 번 들려준다.
 * - 버튼은 모두 소리 없는 키캡(.silentkey)이라 전역 클릭음과 겹치지 않는다.
 */
export function SoundPackSection() {
  const settings = useSyncExternalStore(subscribeSoundSettings, getSoundSettings, getServerSoundSettings);

  const choose = (id: string) => {
    const next = withSoundPack(getSoundSettings(), id);
    setSoundSettings(next);
    if (shouldPreviewOnChoose(next)) previewSoundPack(id);
  };

  const preview = () => {
    const latest = getSoundSettings();
    if (canPreviewSound(latest)) previewSoundPack(latest.pack);
  };

  return (
    <MyRoomSection id="myroom-sound" title="타건음" description="타자를 칠 때 나는 소리를 골라요. 켜고 끄기와 음량은 설정에서 바꿀 수 있어요.">
      <SoundPackPicker settings={settings} onChoose={choose} onPreview={preview} />
    </MyRoomSection>
  );
}

/** 그리기만 하는 부분(상태별 테스트용) */
export function SoundPackPicker({
  settings,
  onChoose,
  onPreview,
}: {
  settings: SoundSettings;
  onChoose: (id: string) => void;
  onPreview: () => void;
}) {
  const options = soundPackOptions(settings);
  const status = soundStatusText(soundPackStatus(settings));
  const canPreview = canPreviewSound(settings);

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="타건음" className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={o.selected}
            data-pressed={o.selected}
            onClick={() => onChoose(o.id)}
            className={silentKeycapClass(o.selected ? "primary" : "default", "md", "min-w-0 justify-center whitespace-nowrap px-2")}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <button
          type="button"
          disabled={!canPreview}
          onClick={onPreview}
          className={silentKeycapClass("default", "sm", "w-full shrink-0 justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-36")}
        >
          <SpeakerIcon muted={!canPreview} className="h-5 w-5" />
          미리듣기
        </button>
        <p role="status" className="min-h-5 text-sm text-muted">
          {status ?? ""}
        </p>
      </div>
    </div>
  );
}
