"use client";

import { CharacterSection } from "@/components/myroom/character-section";
import { NicknameSection } from "@/components/myroom/nickname-section";
import { RecordsSection } from "@/components/myroom/records-section";
import { SoundPackSection } from "@/components/myroom/sound-pack-section";
import { titleClass } from "@/components/ui";

const shell = "mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-4 pb-10 lg:max-w-6xl lg:gap-8 lg:px-8 lg:pt-10";

/**
 * 내 정보: 내 캐릭터 · 닉네임 · 타건음 · 내 기록. 게스트도 들어올 수 있다.
 * 타건음 6종 고르기·미리듣기는 여기(SoundPackSection), 소리 켜기/끄기·음량·화면 테마는 헤더 "설정" 창에 있다.
 * 모바일은 위아래로 쌓고, 데스크톱은 왼쪽(나를 꾸미는 칸들)·오른쪽(기록) 두 줄.
 * 새 칸(꾸미기 등)은 components/myroom/ 에 MyRoomSection 으로 만들어 왼쪽 줄에 더한다.
 */
export function MeClient() {
  return (
    <main className={shell}>
      <h1 className={`${titleClass} text-4xl lg:text-6xl`}>내 정보</h1>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-5 lg:gap-8">
          <CharacterSection />
          <NicknameSection />
          <SoundPackSection />
        </div>
        <RecordsSection />
      </div>
    </main>
  );
}
