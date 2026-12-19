"use client";

import { DailyEntryCard } from "@/components/daily/daily-entry-card";
import { WallEntryCard } from "@/components/wall/wall-entry-card";
import { CharacterPanel } from "./character-panel";
import { RoomPanel } from "./room-panel";

/**
 * 온라인 게임 로비: 왼쪽 내 캐릭터 + 오늘의 필사 + 벽 뚫기, 오른쪽 방 목록.
 * 모바일은 위아래로: 캐릭터 → 방 → 오늘의 필사 → 벽 뚫기(방 만들기·참가가 먼저 보이게). 왼쪽 묶음은 모바일에서 display: contents.
 */
export function LobbyClient() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-4 pb-10 lg:grid lg:max-w-6xl lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-8 lg:px-8 lg:pt-8">
      <h1 className="sr-only">키배온 로비</h1>
      <div className="max-lg:contents lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-5">
        <div className="order-1 lg:order-none">
          <CharacterPanel />
        </div>
        <div className="order-3 lg:order-none">
          <DailyEntryCard />
        </div>
        <div className="order-4 lg:order-none">
          <WallEntryCard />
        </div>
      </div>
      <div className="order-2 min-w-0 lg:order-none">
        <RoomPanel />
      </div>
    </main>
  );
}
