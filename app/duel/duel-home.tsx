"use client";

import { CodeJoinForm, CreateRoomForm } from "@/components/duel/room-entry";
import { DuelHeader } from "@/components/duel/page-header";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { ROOM_CODE_LENGTH } from "@/lib/duel/room-code";

export function DuelHome() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-10 lg:max-w-5xl lg:gap-10 lg:px-8 lg:pt-12">
      <DuelHeader title="친구와 대결" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-2xl lg:text-3xl`}>방 만들기</h2>
            <p className="text-sm text-muted">방을 만들고 초대 링크를 친구에게 보내요. 회원가입은 필요 없어요.</p>
          </div>
          <CreateRoomForm />
        </SketchPanel>

        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-2xl lg:text-3xl`}>코드로 들어가기</h2>
            <p className="text-sm text-muted">친구에게 받은 {ROOM_CODE_LENGTH}자리 코드를 넣어요.</p>
          </div>
          <CodeJoinForm />
        </SketchPanel>
      </div>
    </main>
  );
}
