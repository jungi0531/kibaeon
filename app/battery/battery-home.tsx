"use client";

import { BatteryCodeForm, BatteryCreateForm } from "@/components/battery/battery-entry";
import { DuelHeader } from "@/components/duel/page-header";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { FULL_BATTERY } from "@/lib/battery/engine";
import { useAuth } from "@/components/use-auth";
import { ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { createIntro } from "@/lib/lobby/create-card";

export function BatteryHome() {
  const auth = useAuth();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-10 lg:max-w-5xl lg:gap-10 lg:px-8 lg:pt-12">
      <DuelHeader title="배터리 쟁탈전 (2~4명)" />
      <p className="-mt-3 text-sm text-muted lg:-mt-6 lg:text-base">
        키캡 친구들이 배터리를 걸고 겨뤄요. 바닥에 떨어진 배터리 단어를 먼저 쳐서 줍고, 상대의 단어를 쳐서 방전시켜요. {FULL_BATTERY}칸이면 완충 승리!
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-2xl lg:text-3xl`}>배터리 방 만들기</h2>
            <p className="text-sm text-muted">{createIntro(auth)}</p>
          </div>
          <BatteryCreateForm />
        </SketchPanel>

        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-2xl lg:text-3xl`}>방 코드로 들어가기</h2>
            <p className="text-sm text-muted">친구에게 받은 {ROOM_CODE_LENGTH}자리 코드를 넣어요.</p>
          </div>
          <BatteryCodeForm />
        </SketchPanel>
      </div>
    </main>
  );
}
