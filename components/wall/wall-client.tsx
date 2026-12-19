"use client";

/**
 * /wall 화면 전환: 인트로(팩 고르기) → 경기 → 결과(복습 노트·틀린 벽 다시 도전).
 * 최고 기록은 PC·모바일을 따로(lib/wall/storage.ts), 저장 실패는 조용히 넘어간다.
 */
import { useState } from "react";
import { useCharacter } from "@/components/use-character";
import { useCoarsePointer } from "@/components/use-coarse-pointer";
import { prepareSound } from "@/lib/sound";
import { questionById } from "@/lib/wall/data";
import type { WallDevice, WallGameState, WallMode } from "@/lib/wall/engine";
import { EMPTY_BEST, loadMissedIds, mergeMissedIds, saveMissed, saveRun, type WallBest } from "@/lib/wall/storage";
import type { WallPack, WallQuestion } from "@/lib/wall/types";
import { browserStore, notifyWallRecords, useSavedMissedIds, useWallBest } from "./wall-records";
import { WallIntroView } from "./wall-intro";
import { WallPlay } from "./wall-play";
import { WallResultView, type WallRunSummary } from "./wall-result";

type Screen =
  | { kind: "intro" }
  | { kind: "play"; mode: WallMode; questions: readonly WallQuestion[]; run: number }
  | { kind: "result"; summary: WallRunSummary; best: WallBest; isNewBest: boolean; questions: readonly WallQuestion[] };

const toQuestions = (ids: readonly string[]): WallQuestion[] =>
  ids.flatMap((id) => {
    const q = questionById(id);
    return q ? [q] : [];
  });

/** 경기가 끝나면 기록을 저장하고 결과 요약을 만든다 */
const finishRun = (state: WallGameState, device: WallDevice, played: readonly WallQuestion[]) => {
  const store = browserStore();
  const missedIds = state.missed.map((q) => q.id);
  const passedIds = state.mode === "retry" ? played.map((q) => q.id).filter((id) => !missedIds.includes(id)) : [];
  saveMissed(store, toQuestions(mergeMissedIds(loadMissedIds(store), missedIds, passedIds)));
  const merged =
    state.mode === "normal"
      ? saveRun(store, device, { score: state.score, maxCombo: state.maxCombo, clearedWalls: state.cleared })
      : { best: EMPTY_BEST, isNewBest: false };
  notifyWallRecords();
  const summary: WallRunSummary = {
    mode: state.mode,
    score: state.score,
    maxCombo: state.maxCombo,
    cleared: state.cleared,
    bossCleared: state.bossCleared,
    missed: state.missed,
  };
  return { summary, ...merged };
};

export function WallClient() {
  const coarse = useCoarsePointer();
  const device: WallDevice = coarse ? "mobile" : "pc";
  const character = useCharacter();
  const best = useWallBest(device);
  const savedMissed = useSavedMissedIds();
  const [pack, setPack] = useState<WallPack>("all");
  const [screen, setScreen] = useState<Screen>({ kind: "intro" });
  const [runs, setRuns] = useState(0);

  const start = (mode: WallMode, questions: readonly WallQuestion[] = []) => {
    prepareSound();
    setRuns((n) => n + 1);
    setScreen({ kind: "play", mode, questions, run: runs + 1 });
    window.scrollTo?.({ top: 0 });
  };

  if (screen.kind === "play") {
    return (
      <WallPlay
        key={screen.run}
        pack={pack}
        mode={screen.mode}
        questions={screen.questions}
        device={device}
        character={character}
        fixedLayout={coarse}
        onQuit={() => setScreen({ kind: "intro" })}
        onFinish={(state) => {
          const done = finishRun(state, device, screen.questions);
          setScreen({ kind: "result", ...done, best: state.mode === "normal" ? done.best : best, questions: screen.questions });
        }}
      />
    );
  }

  if (screen.kind === "result") {
    return (
      <WallResultView
        summary={screen.summary}
        best={screen.best}
        isNewBest={screen.isNewBest}
        onAgain={() => (screen.summary.mode === "retry" ? start("retry", screen.questions) : start("normal"))}
        onRetryMissed={() => start("retry", screen.summary.missed)}
        onBack={() => setScreen({ kind: "intro" })}
      />
    );
  }

  return (
    <WallIntroView
      pack={pack}
      onPack={setPack}
      onStart={() => start("normal")}
      best={best}
      savedMissed={savedMissed.length}
      onRetrySaved={() => start("retry", toQuestions(savedMissed))}
    />
  );
}
