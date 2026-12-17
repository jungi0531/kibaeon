"use client";

import { useEffect, useRef, useState } from "react";
import { SentenceView } from "@/components/sentence-view";
import { TypingInput, useTypingSession } from "@/components/typing";
import { countdownSeconds, opponentOf } from "@/lib/duel/machine";
import { PROGRESS_INTERVAL_MS, RECONNECT_GRACE_MS } from "@/lib/duel/protocol";
import { commonPrefixLength } from "@/lib/hangul";
import { formatSeconds, liveStats, sessionProgress } from "@/lib/practice";
import { getSentence } from "@/lib/sentences";
import { createThrottle } from "@/lib/throttle";
import type { useDuelRoom } from "./use-duel-room";

type Room = ReturnType<typeof useDuelRoom>;

export function DuelPlay({ room }: { room: Room }) {
  const { state, now, send } = room;
  const sentence = getSentence(state.sentenceId ?? 0);
  if (!sentence || state.startAt === null) return <p className="text-muted">문장을 불러오지 못했어요.</p>;
  return <PlayArea room={room} text={sentence.text} startAt={state.startAt} now={now} send={send} />;
}

function PlayArea({
  room,
  text,
  startAt,
  now,
  send,
}: {
  room: Room;
  text: string;
  startAt: number;
  now: number;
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
    onChange: (s) =>
      throttle.push({
        typedJamo: s.jamo.length,
        correctJamo: commonPrefixLength(s.jamo, s.targetJamo),
        progress: sessionProgress(s),
      }),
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
  const opponentProgress = opponent ? (state.progress[opponent.playerId]?.progress ?? 0) : 0;
  const opponentDone = opponent ? !!state.results[opponent.playerId] : false;
  const myProgress = sessionProgress(session);
  const stats = liveStats(session, counting ? startAt : (finishedAt ?? now));
  const seconds = countdownSeconds(state, now);
  const goneLeft =
    state.opponentGoneSince !== null ? Math.max(0, Math.ceil((state.opponentGoneSince + RECONNECT_GRACE_MS - now) / 1000)) : null;
  const graceLeft = state.finishDeadline !== null ? Math.max(0, Math.ceil((state.finishDeadline - now) / 1000)) : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
      {/* 내 영역 */}
      <section className="order-2 flex flex-col gap-4 lg:order-1 lg:gap-6">
        <div className="relative rounded-xl border border-border bg-surface px-4 py-4 lg:px-10 lg:py-10">
          <SentenceView text={text} chars={view.chars} extra={view.extra} />
          {counting && (
            <div
              role="status"
              aria-live="assertive"
              className="absolute inset-0 flex items-center justify-center rounded-xl bg-surface/90 text-6xl font-bold tabular-nums lg:text-8xl"
            >
              {seconds > 0 ? seconds : "시작!"}
            </div>
          )}
        </div>

        <TypingInput
          ref={inputRef}
          readOnly={counting || done}
          placeholder={counting ? "곧 시작해요…" : done ? "완주했어요!" : "위 문장을 따라 쳐 보세요"}
          {...inputProps}
        />

        <dl className="grid grid-cols-3 gap-2 lg:gap-4">
          <MiniStat label="타수" value={`${stats.wpm}`} unit="타/분" />
          <MiniStat label="정확도" value={`${stats.accuracy}`} unit="%" />
          <MiniStat label="시간" value={formatSeconds(stats.elapsedMs)} />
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
      <aside className="order-1 flex flex-col gap-3 lg:order-2 lg:gap-6 lg:rounded-xl lg:border lg:border-border lg:p-6">
        <h2 className="hidden text-lg font-bold lg:block">진행 상황</h2>
        <ProgressRow label="나" progress={myProgress} done={done} />
        <ProgressRow
          label={opponent?.nickname ?? "상대"}
          progress={opponentProgress}
          done={opponentDone}
          muted={goneLeft !== null}
        />
        {goneLeft !== null && (
          <p role="status" className="text-sm text-danger">
            상대 연결이 끊겼어요. {goneLeft}초 기다리는 중…
          </p>
        )}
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
        className="h-2 w-full overflow-hidden rounded-full bg-border lg:h-3"
      >
        <div className="h-full rounded-full bg-fg transition-[width] duration-150" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function MiniStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex flex-col rounded-lg border border-border px-3 py-2 lg:px-5 lg:py-4">
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className="text-lg font-semibold whitespace-nowrap tabular-nums lg:text-2xl">
        {value}
        {unit && <span className="ml-0.5 text-xs font-normal text-muted lg:text-sm">{unit}</span>}
      </dd>
    </div>
  );
}
