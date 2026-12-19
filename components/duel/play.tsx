"use client";

import { useEffect, useRef, useState } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { SentenceView } from "@/components/sentence-view";
import { cellClass } from "@/components/ui";
import { TypingInput, useTypingSession } from "@/components/typing";
import { useCoarsePointer } from "@/components/use-coarse-pointer";
import { useCountdownSound } from "@/components/use-countdown-sound";
import { useDisplayClock } from "@/components/use-display-clock";
import { useTapFocus } from "@/components/use-tap-focus";
import { duelInputLock, duelInputPlaceholder } from "@/lib/duel/input-lock";
import { opponentOf } from "@/lib/duel/machine";
import { createTypoTracker, raceLanes, trackTypo } from "@/lib/duel/race";
import { createSlipTracker, feedSlip } from "@/lib/duel/slips";
import { PROGRESS_INTERVAL_MS } from "@/lib/duel/protocol";
import { playClock, playClockKey, scoreCaption, scoreSides } from "@/lib/duel/view";
import { LIVE_WPM_PLACEHOLDER, evaluateChars, formatLiveWpm, formatSeconds, liveStats, progressSnapshot, sessionProgress } from "@/lib/practice";
import { getSentence } from "@/lib/sentences";
import { duelCountdownSnapshot } from "@/lib/sound";
import { createThrottle } from "@/lib/throttle";
import { RaceTrack, useSlipHits } from "./race-track";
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

  // 내 확정 오타(조합 중이 아닐 때 새로 틀린 글자) → 캐릭터 흔들기
  const typoRef = useRef(createTypoTracker());
  const [myHits, setMyHits] = useState(0);

  // 오타 명장면: 입력 스냅숏마다 확실한 오타만 모은다(조합 중은 판정하지 않음)
  const slipRef = useRef(createSlipTracker());
  const { reportSlips } = room;

  // 입력 잠금(readOnly)과 입력 허용을 나눈다: 카운트다운 중에도 입력창을 열어 두어 iOS 에서 미리 탭해 키보드를 띄울 수 있게 하고,
  // 세션 반영(진행도 전송·오타·슬립·완료)은 경기 시작 뒤부터. 판마다 새로 만들어지는 입력창(key=round)이라 매 판 카운트다운에 해당
  const counting = state.phase === "countdown";
  const coarse = useCoarsePointer();

  const { session, done, inputProps, view } = useTypingSession(text, {
    startedAt: startAt,
    // 완주는 훅이 따로 막는다(done). 여기서 false 로 바꾸면 완주한 문장 대신 빈 글이 보인다
    accepting: duelInputLock({ phase: state.phase, done: false }).accepting,
    onChange: (s, composing) => {
      throttle.push(progressSnapshot(s));
      const typo = trackTypo(typoRef.current, evaluateChars(text, s.value, composing), composing, Date.now());
      typoRef.current = typo.tracker;
      if (typo.hit) setMyHits((n) => n + 1);
      const slips = feedSlip(slipRef.current, { value: s.value, composing, target: text, now: Date.now() });
      if (slips.slips !== slipRef.current.slips) reportSlips(round, slips.slips);
      slipRef.current = slips;
    },
    onComplete: (result) => {
      setFinishedAt(startAt + result.timeMs);
      throttle.flush();
      send({ type: "finish", playerId: me, round, ...result });
    },
  });

  const lock = duelInputLock({ phase: state.phase, done });

  // 데스크톱용: 시작하면 포커스. iOS 는 제스처 밖 focus() 로 키보드를 띄우지 않으니 카운트다운 중 탭(아래 tap)이 핵심
  useEffect(() => {
    if (!counting) inputRef.current?.focus();
  }, [counting]);
  // 빈 곳 탭 → 사용자 제스처 안에서 동기 focus(iOS 키보드가 열림). 입력창·버튼 위는 기본 동작 그대로
  const tap = useTapFocus(inputRef, !lock.readOnly);

  const opponent = opponentOf(state);
  const opponentDone = opponent ? !!state.results[opponent.playerId] : false;
  const opponentHits = useSlipHits(opponent ? state.progress[opponent.playerId] : undefined);
  const lanes = raceLanes(state, { progress: sessionProgress(session), keystrokes: session.keystrokes });
  const hits = opponent ? { [me]: myHits, [opponent.playerId]: opponentHits } : { [me]: myHits };

  // 화면 시계(표시용): 보이는 값(카운트다운 초, 0.1초 경과, 남은 초)이 바뀔 때만 다시 그린다
  const clockActive = state.phase === "countdown" || state.phase === "playing";
  const now = useDisplayClock(clockActive, (t) => playClockKey(state, t, finishedAt));
  const { countdown: seconds, elapsedMs, goneLeft, graceLeft } = playClock(state, now, finishedAt);
  // 시작 카운트다운 효과음: 화면 숫자와 같은 seconds, 판 구분은 라운드 번호
  useCountdownSound(duelCountdownSnapshot({ round, phase: state.phase, seconds }));
  const stats = liveStats(session, counting ? startAt : (finishedAt ?? now));
  const wpmText = formatLiveWpm(stats);

  return (
    <div className="flex flex-col gap-2.5 lg:gap-6" onPointerDown={tap.onPointerDown} onMouseDown={tap.onMouseDown}>
      {/* 점수 + 달리기 트랙: 모바일은 위에 얇게(점수 한 줄 + 작은 트랙, 문장·입력창이 키보드 위에 남도록), 데스크톱은 넓게 한 줄 */}
      <SketchPanel as="div" tone="soft" className="flex flex-col gap-1.5 p-2 lg:gap-4 lg:p-6">
        <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-8">
          <div className="lg:w-64 lg:shrink-0">
            <ScoreBoard sides={scoreSides(state)} caption={scoreCaption(state)} dense />
          </div>
          <RaceTrack lanes={lanes} hits={hits} dimmed={goneLeft !== null ? (opponent?.playerId ?? null) : null} className="lg:flex-1" />
        </div>
        {goneLeft !== null && (
          <p role="status" className="text-sm text-danger">
            상대 연결이 끊겼어요. {goneLeft}초 기다리는 중…
          </p>
        )}
      </SketchPanel>

      <section className="flex flex-col gap-2.5 lg:gap-6">
        <SketchPanel as="div" className="px-4 py-3 lg:px-10 lg:py-10">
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
          data-testid="duel-input"
          readOnly={lock.readOnly}
          placeholder={duelInputPlaceholder({ phase: state.phase, done, coarse })}
          className="max-lg:py-2.5"
          {...inputProps}
        />

        {/* 모바일: 한 줄 띠(입력창 아래, 키보드에 가려져도 괜찮게 얇게). 데스크톱: 칸 세 개 */}
        <dl className={`flex items-baseline justify-between gap-2 px-3 py-1.5 ${cellClass} lg:grid lg:grid-cols-3 lg:gap-4 lg:border-0 lg:bg-transparent lg:p-0`}>
          <MiniStat label="타수" value={wpmText} unit={wpmText === LIVE_WPM_PLACEHOLDER ? undefined : "타/분"} />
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
    </div>
  );
}

function MiniStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className={`flex items-baseline gap-1 lg:flex-col lg:items-stretch lg:gap-0 lg:px-5 lg:py-4 lg:rounded-lg lg:border-2 lg:border-border lg:bg-surface`}>
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className="font-sans text-plain-sm font-semibold whitespace-nowrap tabular-nums lg:text-plain-2xl">
        {value}
        {unit && <span className="ml-0.5 text-plain-xs font-normal text-muted lg:text-plain-sm">{unit}</span>}
      </dd>
    </div>
  );
}
