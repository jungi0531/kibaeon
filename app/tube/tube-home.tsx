"use client";

import { DuelHeader } from "@/components/duel/page-header";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { TubeCodeForm, TubeCreateForm } from "@/components/tube/tube-entry";
import { titleClass } from "@/components/ui";
import { ROOM_CODE_LENGTH } from "@/lib/duel/room-code";

export function TubeHome() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-10 lg:max-w-5xl lg:gap-10 lg:px-8 lg:pt-12">
      <DuelHeader title="튜브 대전 (2~4명)" />
      <p className="-mt-3 text-sm text-muted lg:-mt-6 lg:text-base">
        키캡 친구들이 튜브를 타고 둥실둥실. 상대의 단어를 쳐서 튜브를 빼고, 내 단어를 쳐서 채워요. 8칸이면 구조, 0칸이면 풍덩!
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-2xl lg:text-3xl`}>튜브 방 만들기</h2>
            <p className="text-sm text-muted">방을 만들고 초대 링크를 친구들에게 보내요. 회원가입은 필요 없어요.</p>
          </div>
          <TubeCreateForm />
        </SketchPanel>

        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-2xl lg:text-3xl`}>방 코드로 들어가기</h2>
            <p className="text-sm text-muted">친구에게 받은 {ROOM_CODE_LENGTH}자리 코드를 넣어요.</p>
          </div>
          <TubeCodeForm />
        </SketchPanel>
      </div>
    </main>
  );
}
