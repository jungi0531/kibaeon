"use client";

import { useEffect, useRef, useState } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { SentenceView } from "@/components/sentence-view";
import { cellClass, titleClass } from "@/components/ui";
import { TypingInput, useTypingSession } from "@/components/typing";
import { useDisplayClock } from "@/components/use-display-clock";
import { opponentOf } from "@/lib/duel/machine";
import { PROGRESS_INTERVAL_MS } from "@/lib/duel/protocol";
import { playClock, playClockKey, roomNicknames, roundNumber, scoreSides } from "@/lib/duel/view";
import { formatSeconds, liveStats, progressSnapshot, sessionProgress } from "@/lib/practice";
import { getSentence } from "@/lib/sentences";
import { createThrottle } from "@/lib/throttle";
import { ScoreBoard } from "./score-board";
import type { useDuelRoom } from "./use-duel-room";

type Room = ReturnType<typeof useDuelRoom>;

export function DuelPlay({ room }: { room: Room }) {
  const { state, send } = room;
  const sentence = getSentence(state.sentenceId ?? 0);
  if (!sentence || state.startAt === null) return <p className="text-muted">문장을 불러오지 못했어요.</p>;
  return <PlayArea room={room} text={sentence.text} startAt={state.startAt} send={send} />;
}

function PlayArea({
  room,
  text,
  startAt,
  send,
}: {
  room: Room;
  text: string;
  startAt: number;
  send: Room["send"];
}) {
  const { state } = room;
  const me = state.meId;
  const round = state.round;
  const inputRef = useRef<HTMLInputElement>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);

  // progress 는 최대 10회/초, 마지막 값은 반드시 전송
  const [throttle] = useState(() =>
    createThrottle(
      (p: { typedJamo: number; correctJamo: number; progress: number }) =>
        send({ type: "progress", playerId: me, round, ...p }),
      PROGRESS_INTERVAL_MS,
    ),
  );
  useEffect(() => () => throttle.cancel(), [throttle]);

  const { session, done, inputProps, view } = useTypingSession(text, {
    startedAt: startAt,
    onChange: (s) => throttle.push(progressSnapshot(s)),
    onComplete: (result) => {
      setFinishedAt(startAt + result.timeMs);
      throttle.flush();
      send({ type: "finish", playerId: me, round, ...result });
    },
  });

  const counting = state.phase === "countdown";
  useEffect(() => {
    if (!counting) inputRef.current?.focus();
  }, [counting]);

  const opponent = opponentOf(state);
  const opponentName = opponent ? (roomNicknames(state).get(opponent.playerId) ?? opponent.nickname) : "상대";
  const opponentProgress = opponent ? (state.progress[opponent.playerId]?.progress ?? 0) : 0;
  const opponentDone = opponent ? !!state.results[opponent.playerId] : false;
  const myProgress = sessionProgress(session);

  // 화면 시계(표시용): 보이는 값(카운트다운 초, 0.1초 경과, 남은 초)이 바뀔 때만 다시 그린다
  const clockActive = state.phase === "countdown" || state.phase === "playing";
  const now = useDisplayClock(clockActive, (t) => playClockKey(state, t, finishedAt));
  const { countdown: seconds, elapsedMs, goneLeft, graceLeft } = playClock(state, now, finishedAt);
  const stats = liveStats(session, counting ? startAt : (finishedAt ?? now));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
      {/* 내 영역 */}
      <section className="order-2 flex flex-col gap-4 lg:order-1 lg:gap-6">
        <SketchPanel as="div" className="px-4 py-4 lg:px-10 lg:py-10">
          <SentenceView text={text} chars={view.chars} extra={view.extra} />
          {counting && (
            <div
              role="status"
              aria-live="assertive"
              className="absolute inset-0 flex items-center justify-center rounded-[inherit] bg-surface font-hand text-7xl font-bold tabular-nums lg:text-9xl"
            >
              {seconds > 0 ? seconds : "시작!"}
            </div>
          )}
        </SketchPanel>

        <TypingInput
          ref={inputRef}
          readOnly={counting || done}
          placeholder={counting ? "곧 시작해요…" : done ? "완주했어요!" : "위 문장을 따라 쳐 보세요"}
          {...inputProps}
        />

        <dl className="grid grid-cols-3 gap-2 lg:gap-4">
          <MiniStat label="타수" value={`${stats.wpm}`} unit="타/분" />
          <MiniStat label="정확도" value={`${stats.accuracy}`} unit="%" />
          <MiniStat label="시간" value={formatSeconds(elapsedMs)} />
        </dl>

        <p role="status" className="min-h-5 text-sm text-muted">
          {done
            ? opponentDone
              ? "둘 다 완주했어요!"
              : `완주! 상대를 기다리는 중… ${graceLeft ?? ""}초`
            : opponentDone && graceLeft !== null
              ? `상대가 먼저 끝냈어요. ${graceLeft}초 안에 마무리해요!`
              : ""}
        </p>
      </section>

      {/* 진행 상황 */}
      <aside className="order-1 flex flex-col gap-3 lg:order-2 lg:gap-6">
        <SketchPanel as="div" tone="soft" className="flex flex-col gap-3 p-3 lg:gap-5 lg:p-6">
        <ScoreBoard sides={scoreSides(state)} roundNumber={roundNumber(state)} />
        <h2 className={`${titleClass} hidden text-2xl lg:block`}>진행 상황</h2>
        <ProgressRow label="나" progress={myProgress} done={done} />
        <ProgressRow
          label={opponentName}
          progress={opponentProgress}
          done={opponentDone}
          muted={goneLeft !== null}
        />
        {goneLeft !== null && (
          <p role="status" className="text-sm text-danger">
            상대 연결이 끊겼어요. {goneLeft}초 기다리는 중…
          </p>
        )}
        </SketchPanel>
      </aside>
    </div>
  );
}

function ProgressRow({ label, progress, done, muted }: { label: string; progress: number; done: boolean; muted?: boolean }) {
  const percent = Math.round(progress * 100);
  return (
    <div className={`flex flex-col gap-1 ${muted ? "opacity-50" : ""}`}>
      <div className="flex items-baseline justify-between gap-2 text-sm lg:text-base">
        <span className="truncate font-medium">{label}</span>
        <span className="shrink-0 text-muted tabular-nums">{done ? "완주" : `${percent}%`}</span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} 진행률`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-3 w-full overflow-hidden rounded-[4px] border-2 border-fg bg-bg lg:h-4"
      >
        <div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function MiniStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className={`flex flex-col px-3 py-2 lg:px-5 lg:py-4 ${cellClass}`}>
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className="text-lg font-semibold whitespace-nowrap tabular-nums lg:text-2xl">
        {value}
        {unit && <span className="ml-0.5 text-xs font-normal text-muted lg:text-sm">{unit}</span>}
      </dd>
    </div>
  );
}
