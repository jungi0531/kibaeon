"use client";

/**
 * 배터리 쟁탈전 경기 화면. 판정·계산은 lib/battery/* 의 순수 함수, 여기서는 그리기만 한다.
 * 모바일·데스크톱 모두 같은 순서(한 가지 배치만 그려 같은 식별자가 두 번 나오지 않게):
 *   상단 바(다음 방전) → 아레나(무대: 상대 좌석·바닥 배터리 2개·내 좌석, 좌석 옆 칸 숫자) → 입력창.
 * - 모바일(390×844): 경기 중 머리말·방 제목을 접고(useTypingMode) 무대 244px, 입력창 하단이 화면 위 340px 안.
 * - 데스크톱(1440×900): 스크롤 없이 한 화면(무대 높이 clamp).
 * - 연출(돌진·복귀·넉백)은 무대 안 캐릭터에만 건다. 입력창은 절대 흔들거나 잠그거나 다시 만들지 않는다(포커스 유지).
 */
import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { useCoarsePointer } from "@/components/use-coarse-pointer";
import { isAlive, playerOf, type BatteryGame } from "@/lib/battery/engine";
import { batteryInputLock, batteryInputPlaceholder, tapFocusesInput } from "@/lib/battery/input-lock";
import { matchWord, type WordMatch } from "@/lib/battery/match";
import { batteryPhase, drainCountdown, hostNowOf, myTargets, showLate } from "@/lib/battery/room";
import { batteryNames, lateMessage, opponentsOf, startCountdownSeconds } from "@/lib/battery/view";
import { batteryWordPackLabels } from "@/lib/battery/words";
import { countJamo } from "@/lib/hangul";
import { batteryCountdownSnapshot } from "@/lib/sound";
import { useCountdownSound } from "@/components/use-countdown-sound";
import { Arena } from "./arena";
import type { BatteryRoom } from "./use-battery-room";
import { useArena } from "./use-arena";
import { useWordInput } from "./use-word-input";

/** 탭 포커스를 양보할 상호작용 요소(입력창 자체 포함) */
const INTERACTIVE = "input, textarea, select, button, a[href], label, [role='button'], [contenteditable='true'], [tabindex]:not([tabindex='-1'])";

export function BatteryPlay({ room, now }: { room: BatteryRoom; now: number }) {
  const game = room.state.game;
  if (!game) return null;
  return <PlayArea room={room} game={game} now={now} />;
}

function PlayArea({ room, game, now }: { room: BatteryRoom; game: BatteryGame; now: number }) {
  const { state, claim, sendIntent } = room;
  const meId = state.meId;
  const hostNow = hostNowOf(state, now);
  const phase = batteryPhase(state, hostNow);
  const me = playerOf(game, meId);
  const out = me !== undefined && !isAlive(me);
  // 입력 잠금(readOnly)과 제출 허용을 나눈다: 카운트다운 중에도 참가자는 입력창을 탭해 iOS 키보드를 미리 열 수 있다
  const lock = batteryInputLock({ phase, isPlayer: me !== undefined, alive: me !== undefined && isAlive(me) });
  const canType = lock.canSubmit;
  const coarse = useCoarsePointer();
  const targets = myTargets(state);
  // 경기 시작 카운트다운 효과음(방전 카운트다운과 별개): 상단 배지와 같은 초, 판 구분은 게임 번호
  const startSeconds = startCountdownSeconds(game, hostNow);
  useCountdownSound(batteryCountdownSnapshot({ game: game.game, phase, seconds: startSeconds }));

  // 제출: 내 캐릭터가 먼저 돌진(예측)하고, 방장에게 claim. 연출은 입력을 막지 않는다
  const dashRef = useRef<(word: string) => void>(() => {});
  const submit = useCallback(
    (word: string) => {
      dashRef.current(word);
      claim(word);
    },
    [claim],
  );
  const { value, inputProps } = useWordInput(targets.words, submit, lock);
  const arena = useArena({ game, meId, value, targets, canType, intents: state.intents, late: state.late, sendIntent });
  useEffect(() => {
    dashRef.current = arena.dash;
  }, [arena.dash]);

  const names = batteryNames(game);
  const inputRef = useRef<HTMLInputElement>(null);
  const late = showLate(state, now) ? state.late : null;

  // 데스크톱용: 시작하면 포커스. iOS 는 제스처 밖 focus() 로 키보드를 띄우지 않으니 카운트다운 중 탭(아래 handlePointerDown)이 핵심
  useEffect(() => {
    if (canType) inputRef.current?.focus();
  }, [canType]);

  // 빈 곳 탭 → 사용자 제스처 안에서 동기 focus(iOS 키보드가 열림). 입력창·버튼 위는 기본 동작 그대로
  const tapFocusedRef = useRef(false);
  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const onInteractive = e.target instanceof Element && e.target.closest(INTERACTIVE) !== null;
    tapFocusedRef.current = tapFocusesInput({ canFocus: !lock.readOnly, pointerType: e.pointerType, onInteractive });
    if (tapFocusedRef.current) inputRef.current?.focus({ preventScroll: true });
  };
  // 탭 뒤 따라오는 호환 mousedown 이 방금 준 포커스를 body 로 빼앗지 않게(터치 탭에만, 마우스 드래그 선택은 그대로)
  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!tapFocusedRef.current) return;
    tapFocusedRef.current = false;
    e.preventDefault();
  };

  const matchOf = (word: string | null): WordMatch | null => (word && canType ? matchWord(value, word) : null);
  const opponents = me ? opponentsOf(game, meId) : [...game.players].sort((a, b) => a.order - b.order);

  return (
    <div className="relative flex flex-col gap-1.5 lg:gap-3" onPointerDown={handlePointerDown} onMouseDown={handleMouseDown}>
      <TopBar game={game} hostNow={hostNow} countdown={phase === "countdown" ? startSeconds : null} />

      <Arena
        game={game}
        meId={meId}
        me={me ?? null}
        opponents={opponents}
        names={names}
        arena={arena}
        matchOf={matchOf}
        keystrokes={countJamo(value)}
        notice={me ? undefined : <Spectating text="다음 판부터 함께해요. 지금은 구경 중이에요" />}
      />

      <div className="relative lg:mx-auto lg:w-full lg:max-w-3xl">
        <input
          ref={inputRef}
          type="text"
          data-testid="battery-input"
          aria-label="단어 입력"
          placeholder={batteryInputPlaceholder({ phase, isPlayer: me !== undefined, out, coarse })}
          className="paper-field w-full px-3 py-2 font-sans text-plain-lg font-normal outline-none read-only:bg-bg lg:px-6 lg:py-3 lg:text-plain-2xl"
          {...inputProps}
        />
        {late && (
          <p
            role="status"
            data-testid="battery-late"
            className="pointer-events-none absolute -top-3 right-3 z-50 -rotate-2 rounded-md border-2 border-danger bg-surface px-2 py-0.5 font-hand text-lg text-danger lg:-top-5 lg:text-2xl"
          >
            {lateMessage(late, names)}
          </p>
        )}
      </div>
      {out && <p className="sr-only">방전됐어요. 남은 경기를 지켜봐요</p>}
    </div>
  );
}

/** 상단 바: 게임 이름 | (시작 카운트다운 배지) | 다음 방전까지 남은 시간 */
function TopBar({ game, hostNow, countdown }: { game: BatteryGame; hostNow: number; countdown: number | null }) {
  const next = drainCountdown(game, hostNow);
  const urgent = countdown === null && next.seconds <= 3;
  const label = next.kind === "drain" ? `다음 방전 ${next.seconds}초` : `끝까지 ${next.seconds}초`;
  const packLabel = batteryWordPackLabels(game.wordPacks).join(" · ");
  return (
    <div className="relative flex h-7 items-center justify-between gap-2 rounded-lg border-2 border-border bg-surface px-2 lg:h-11 lg:px-5">
      <span className="flex min-w-0 items-center gap-1.5 lg:gap-2.5">
        <span className="shrink-0 font-hand text-base leading-none lg:text-2xl">배터리 쟁탈전</span>
        <span
          data-testid="battery-word-packs"
          className="truncate rounded-full border border-border bg-bg px-1.5 py-0.5 text-[10px] leading-none font-semibold text-muted lg:px-2.5 lg:py-1 lg:text-xs"
        >
          {packLabel}
        </span>
      </span>
      {countdown !== null && (
        <p
          role="status"
          data-testid="battery-start-countdown"
          aria-label={`시작까지 ${countdown}초`}
          className="pointer-events-none absolute top-1/2 left-1/2 flex h-6 min-w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-fg bg-surface/90 px-2 font-hand text-xl leading-none lg:h-10 lg:min-w-16 lg:text-4xl"
        >
          {countdown}
        </p>
      )}
      <p
        role="timer"
        aria-live="off"
        data-testid="battery-drain-countdown"
        data-seconds={next.seconds}
        className={`font-sans text-plain-sm font-semibold tabular-nums lg:text-plain-lg ${urgent ? "text-danger" : ""}`}
      >
        {label}
      </p>
    </div>
  );
}

function Spectating({ text }: { text: string }) {
  return (
    <SketchPanel as="div" tone="dashed" double={false} className="bg-surface px-3 py-1 text-center text-sm text-muted lg:py-2 lg:text-base">
      {text}
    </SketchPanel>
  );
}
