"use client";

import { DuelHeader } from "@/components/duel/page-header";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { QuizCodeJoinForm, QuizCreateForm } from "@/components/quiz/quiz-entry";
import { titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { createIntro } from "@/lib/lobby/create-card";
import { QUIZ_HOME_TITLE } from "@/lib/quiz/view";

export function QuizHome() {
  const auth = useAuth();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-10 lg:max-w-5xl lg:gap-10 lg:px-8 lg:pt-12">
      <DuelHeader title={QUIZ_HOME_TITLE} />
      <p className="-mt-3 text-sm text-muted lg:-mt-6 lg:text-base">
        뜻을 보고 4글자 사자성어를 먼저 치는 실시간 퀴즈예요. 혼자서도 바로 할 수 있어요. 초성 힌트 전에 맞히면 2점, 힌트 뒤에 맞히면 1점!
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={titleClass + " text-2xl lg:text-3xl"}>퀴즈 방 만들기</h2>
            <p className="text-sm text-muted">{createIntro(auth)}</p>
          </div>
          <QuizCreateForm />
        </SketchPanel>

        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className={titleClass + " text-2xl lg:text-3xl"}>방 코드로 들어가기</h2>
            <p className="text-sm text-muted">친구에게 받은 {ROOM_CODE_LENGTH}자리 코드를 넣어요.</p>
          </div>
          <QuizCodeJoinForm />
        </SketchPanel>
      </div>
    </main>
  );
}
