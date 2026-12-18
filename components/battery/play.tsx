"use client";

/**
 * 배터리 쟁탈전 경기 화면. 판정·계산은 lib/battery/* 의 순수 함수, 여기서는 그리기만 한다.
 * 모바일·데스크톱 모두 같은 순서(한 가지 배치만 그려 같은 식별자가 두 번 나오지 않게):
 *   상단 바(다음 방전) → 상대 카드 → 공용 바닥 배터리 2칸 → 내 배터리 + 입력창.
 * - 모바일: 경기 중 머리말·방 제목을 접고(useTypingMode) 입력창 하단이 화면 위 340px 안에 오게 촘촘히.
 * - 데스크톱(1440×900): 스크롤 없이 한 화면.
 * - 피격 흔들림은 카드에만 건다. 입력창은 절대 흔들거나 다시 만들지 않는다(포커스 유지).
 */
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { isAlive, playerOf, type BatteryGame, type BatteryKind, type SlotId } from "@/lib/battery/engine";
import { matchWord, type WordMatch } from "@/lib/battery/match";
import { batteryPhase, drainCountdown, hostNowOf, myTargets, showLate } from "@/lib/battery/room";
import { actionFx, batteryChanges, batteryNames, lateMessage, opponentsOf, startCountdownSeconds } from "@/lib/battery/view";
import { playKeySound } from "@/lib/sound";
import { FloorZone } from "./floor-zone";
import { SparkMark } from "./parts";
import { MyBar, NO_FX, OpponentCard, type CardFx } from "./player-card";
import type { BatteryRoom } from "./use-battery-room";
import { useWordInput } from "./use-word-input";

interface Fly {
  key: number;
  slotId: SlotId;
  actorId: string;
  kind: BatteryKind;
}

interface FxState {
  cards: Record<string, CardFx>;
  fly: Fly | null;
  /** 무언가 일어난 횟수(효과음) */
  bumps: number;
}

/** 판 상태가 바뀔 때: 칸 변화 플로팅 숫자, 공격받은 카드 흔들기, 줍기 날아가기. 처음 받은 상태는 재생하지 않는다 */
function useBatteryFx(game: BatteryGame): FxState {
  const [prev, setPrev] = useState(game);
  const [fx, setFx] = useState<FxState>({ cards: {}, fly: null, bumps: 0 });
  if (game !== prev) {
    setPrev(game);
    const changes = batteryChanges(prev, game);
    const action = actionFx(prev, game);
    const ids = Object.keys(changes.deltas);
    if (ids.length > 0 || action) {
      const cards = { ...fx.cards };
      const seq = fx.bumps + 1;
      for (const id of ids) cards[id] = { ...(cards[id] ?? NO_FX), delta: changes.deltas[id], deltaKey: seq };
      if (action?.kind === "attack" && action.targetId) {
        const cur = cards[action.targetId] ?? NO_FX;
        cards[action.targetId] = { ...cur, hits: cur.hits + 1 };
      }
      const fly =
        action?.kind === "pickup" && action.actorId !== null && action.slotId !== null
          ? { key: action.id, slotId: action.slotId, actorId: action.actorId, kind: action.batteryKind ?? "normal" }
          : fx.fly;
      setFx({ cards, fly, bumps: seq });
    }
  }
  useEffect(() => {
    if (fx.bumps > 0) playKeySound();
  }, [fx.bumps]);
  return fx;
}

/** 줍기: 바닥 슬롯에서 주운 사람 카드로 번개 스파크가 날아간다(절대 위치, 레이아웃 영향 없음) */
function FlyLayer({ fly, containerRef }: { fly: Fly | null; containerRef: RefObject<HTMLDivElement | null> }) {
  const sparkRef = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion() ?? false;
  useEffect(() => {
    const box = containerRef.current;
    const spark = sparkRef.current;
    if (!fly || !box || !spark || reduced) return;
    const from = box.querySelector(`[data-fx-slot="${fly.slotId}"]`);
    const to = box.querySelector(`[data-fx-card="${CSS.escape(fly.actorId)}"]`);
    if (!from || !to) return;
    const base = box.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const x0 = a.left + a.width / 2 - base.left;
    const y0 = a.top + a.height / 2 - base.top;
    const x1 = b.left + b.width / 2 - base.left;
    const y1 = b.top + b.height / 2 - base.top;
    const lift = Math.min(y0, y1) - 40;
    const animation = spark.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
        { transform: `translate(${(x0 + x1) / 2}px, ${lift}px) scale(1.25)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.5)`, opacity: 0 },
      ],
      { duration: 520, easing: "cubic-bezier(.3,.7,.4,1)" },
    );
    return () => animation.cancel();
  }, [fly, containerRef, reduced]);
  return (
    <span ref={sparkRef} aria-hidden className="pointer-events-none absolute top-0 left-0 z-20 -mt-3 -ml-3 opacity-0 lg:-mt-5 lg:-ml-5">
      <SparkMark className={fly?.kind === "fast" ? "h-8 w-8 lg:h-12 lg:w-12" : "h-6 w-6 lg:h-9 lg:w-9"} />
    </span>
  );
}

export function BatteryPlay({ room, now }: { room: BatteryRoom; now: number }) {
  const game = room.state.game;
  if (!game) return null;
  return <PlayArea room={room} game={game} now={now} />;
}

function PlayArea({ room, game, now }: { room: BatteryRoom; game: BatteryGame; now: number }) {
  const { state } = room;
  const meId = state.meId;
  const hostNow = hostNowOf(state, now);
  const phase = batteryPhase(state, hostNow);
  const me = playerOf(game, meId);
  const out = me !== undefined && !isAlive(me);
  const canType = phase === "playing" && me !== undefined && isAlive(me);
  const targets = myTargets(state);
  const { value, inputProps } = useWordInput(targets.words, room.claim, !canType);
  const names = batteryNames(game);
  const fx = useBatteryFx(game);
  const inputRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const late = showLate(state, now) ? state.late : null;

  useEffect(() => {
    if (canType) inputRef.current?.focus();
  }, [canType]);

  const matchOf = (word: string | null): WordMatch | null => (word && canType ? matchWord(value, word) : null);
  const opponents = me ? opponentsOf(game, meId) : game.players;

  return (
    <div ref={sceneRef} className="relative flex flex-col gap-1.5 lg:gap-4">
      <TopBar game={game} hostNow={hostNow} countdown={phase === "countdown" ? startCountdownSeconds(game, hostNow) : null} />

      <ul aria-label="상대들" className="grid gap-1.5 lg:gap-4" style={{ gridTemplateColumns: `repeat(${Math.max(1, opponents.length)}, minmax(0, 1fr))` }}>
        {opponents.map((p) => (
          <OpponentCard
            key={p.playerId}
            player={p}
            name={names.get(p.playerId) ?? p.nickname}
            match={matchOf(p.attackWord)}
            winner={game.winnerId === p.playerId}
            fx={fx.cards[p.playerId] ?? NO_FX}
          />
        ))}
      </ul>

      <FloorZone slots={game.slots} matchOf={matchOf} />

      <div className="flex flex-col gap-1.5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-center lg:gap-6">
        {me ? (
          <MyBar player={me} name={names.get(meId) ?? me.nickname} winner={game.winnerId === meId} fx={fx.cards[meId] ?? NO_FX} />
        ) : (
          <Spectating text="다음 판부터 함께해요. 지금은 구경 중이에요" />
        )}
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            data-testid="battery-input"
            aria-label="단어 입력"
            placeholder={phase === "countdown" ? "곧 시작해요…" : out ? "방전됐어요. 남은 경기를 지켜봐요" : me ? "단어를 치고 Enter" : "구경 중이에요"}
            className="paper-field w-full px-3 py-2 font-sans text-plain-lg font-normal outline-none read-only:bg-bg lg:px-6 lg:py-4 lg:text-plain-2xl"
            {...inputProps}
          />
          {late && (
            <p
              role="status"
              data-testid="battery-late"
              className="pointer-events-none absolute -top-3 right-3 z-10 -rotate-2 rounded-md border-2 border-danger bg-surface px-2 py-0.5 font-hand text-lg text-danger lg:-top-5 lg:text-2xl"
            >
              {lateMessage(late, names)}
            </p>
          )}
        </div>
      </div>
      {out && <p className="sr-only">방전됐어요. 남은 경기를 지켜봐요</p>}

      <FlyLayer fly={fx.fly} containerRef={sceneRef} />
    </div>
  );
}

/** 상단 바: 게임 이름 | (시작 카운트다운 배지) | 다음 방전까지 남은 시간 */
function TopBar({ game, hostNow, countdown }: { game: BatteryGame; hostNow: number; countdown: number | null }) {
  const next = drainCountdown(game, hostNow);
  const urgent = countdown === null && next.seconds <= 3;
  const label = next.kind === "drain" ? `다음 방전 ${next.seconds}초` : `끝까지 ${next.seconds}초`;
  return (
    <div className="relative flex h-7 items-center justify-between gap-2 rounded-lg border-2 border-border bg-surface px-2 lg:h-12 lg:px-5">
      <span className="font-hand text-base leading-none lg:text-2xl">배터리 쟁탈전</span>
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
    <SketchPanel as="div" tone="dashed" double={false} className="px-3 py-1 text-center text-sm text-muted lg:py-3 lg:text-base">
      {text}
    </SketchPanel>
  );
}
