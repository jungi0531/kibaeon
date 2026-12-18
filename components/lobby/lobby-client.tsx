"use client";

import { CharacterPanel } from "./character-panel";
import { RoomPanel } from "./room-panel";

/** 온라인 게임 로비: 왼쪽 내 캐릭터, 오른쪽 방 목록. 모바일은 위아래로 */
export function LobbyClient() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-4 pb-10 lg:grid lg:max-w-6xl lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-8 lg:px-8 lg:pt-8">
      <h1 className="sr-only">키배온 로비</h1>
      <div className="lg:sticky lg:top-6">
        <CharacterPanel />
      </div>
      <RoomPanel />
    </main>
  );
}
