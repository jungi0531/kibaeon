"use client";

import { titleClass } from "@/components/ui";
import type { MeTabId } from "@/lib/myroom/tabs";
import { CharacterSection } from "./character-section";
import { MeTabList, MeTabPanels } from "./me-tabs";
import { RecordsSection } from "./records-section";
import { SoundPackSection } from "./sound-pack-section";

const shell =
  "mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-4 pb-10 sm:max-w-2xl lg:max-w-4xl lg:gap-8 lg:px-8 lg:pt-10";

/**
 * 내 정보 화면(그리기만): 가운데 한 폭에 "내 정보" 제목과 꾸미기 / 내 기록 두 탭.
 * - 꾸미기(기본): 내 캐릭터(무대 + 캐릭터 고르기 + 닉네임 바꾸기) → 타건음(6종 + 미리듣기). 게스트·데모도 모두 쓴다.
 * - 내 기록: 요약 + 최근 기록(로그인), 로그인 안내(게스트), 데모 안내 + 필사 달력(출석 도장·그날 쓴 문장).
 * 소리 켜기/끄기·음량·화면 테마는 헤더 "설정" 창에 있다. 어떤 탭인지는 부르는 쪽(app/me)이 주소(?tab=)로 정한다.
 */
export function MeView({ tab, onSelect }: { tab: MeTabId; onSelect: (tab: MeTabId) => void }) {
  return (
    <main className={shell}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <h1 className={`${titleClass} text-4xl lg:text-6xl`}>내 정보</h1>
        <MeTabList tab={tab} onSelect={onSelect} label="내 정보" className="w-full sm:w-80 lg:w-96" />
      </header>
      <MeTabPanels
        tab={tab}
        panels={{
          customize: (
            <>
              <CharacterSection />
              <SoundPackSection />
            </>
          ),
          records: <RecordsSection />,
        }}
      />
    </main>
  );
}
