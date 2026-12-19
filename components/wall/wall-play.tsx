"use client";

/**
 * 벽 뚫기 경기 화면.
 * - 게임 루프: requestAnimationFrame 에서 엔진 tick 을 부르고, 벽 위치(translate3d + scale)·제한시간 막대·임박 표시는
 *   DOM ref 의 style/dataset 을 직접 바꾼다. React setState 는 엔진의 이산 이벤트(version 변화) 때만 한다.
 * - 입력: useWallInput(조합 중 자동 확정 + IME 잔여 방어, blur·readOnly·disabled 없음).
 * - 연출: 통과 = 히트스톱 50ms → 문이 찢어지고 양옆 벽면이 120ms 동안 1.0 → 1.35 로 커지며 밖으로 + 고정 풀 10개 종이 조각.
 *   충돌 = 가벼운 흔들림(4~5px). 임박(75%+) = 문틀 danger 색 + 바닥 그림자 짙게 + 저음 똑딱 최대 2번.
 *   움직임 줄이기면 벽 크기 변화·흔들림·파티클 없이 위치만.
 */
import Image from "next/image";
import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { useTypingMode } from "@/components/duel/use-typing-mode";
import { CrossIcon, DoorIcon, HeartIcon } from "@/components/paper/icons";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { focus as focusRing } from "@/components/ui";
import type { CharacterId } from "@/lib/characters";
import { characterById } from "@/lib/characters";
import { playWallSound } from "@/lib/sound";
import { WALL_COPY, crashHeadline, heartsLabel, wallNumberLabel } from "@/lib/wall/copy";
import {
  MAX_HEARTS,
  canSkipCrash,
  clampDt,
  createWallGame,
  skipCrash,
  submitText,
  tick,
  wallProgress,
  type WallDevice,
  type WallGameState,
  type WallMode,
} from "@/lib/wall/engine";
import { matchDoors } from "@/lib/wall/jamo-match";
import type { WallPack, WallQuestion } from "@/lib/wall/types";
import { PARTICLE_POOL_SIZE, imminentTicksCrossed, isImminent, leanDirection, particleVectors, perspectiveFor, timingLabel, wallTransform } from "@/lib/wall/view";
import { stageHeightFor } from "@/lib/wall/viewport";
import { BOSS_STAMP_SRC } from "./assets";
import { useVisualViewport } from "./use-visual-viewport";
import { useWallInput } from "./use-wall-input";

const DESKTOP_STAGE = 460;
const rng = Math.random;

export interface WallPlayProps {
  pack: WallPack;
  mode: WallMode;
  questions: readonly WallQuestion[];
  device: WallDevice;
  character: CharacterId;
  /** 모바일: visualViewport 에 맞춘 position: fixed 화면 */
  fixedLayout: boolean;
  onFinish: (state: WallGameState) => void;
  onQuit: () => void;
}

export function WallPlay({ pack, mode, questions, device, character, fixedLayout, onFinish, onQuit }: WallPlayProps) {
  useTypingMode(true);
  const reduced = useReducedMotion() ?? false;
  const area = useVisualViewport();
  const [initial] = useState(() => createWallGame({ pack, device, mode, rng, questions }));
  const [snap, setSnap] = useState(initial);
  const stateRef = useRef(initial);
  const stageRef = useRef<HTMLDivElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<HTMLDivElement>(null);
  const particleRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const stageHeight = fixedLayout && area ? stageHeightFor(area.height) : fixedLayout ? 280 : DESKTOP_STAGE;

  /* ------------------------------------------------------------ DOM 직접 그리기(프레임마다) */
  const paint = useCallback(
    (state: WallGameState) => {
      const p = wallProgress(state.wall);
      const persp = perspectiveFor(p, reduced);
      const wall = wallRef.current;
      if (wall && state.phase === "playing") {
        wall.style.transform = wallTransform(persp, stageHeight * 0.34);
        wall.style.opacity = String(persp.opacity);
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `translate3d(-50%, ${Math.round(persp.y * stageHeight * 0.34)}px, 0) scale(${(0.45 + 0.55 * p).toFixed(3)}, 1)`;
      }
      if (timerRef.current) timerRef.current.style.transform = `scaleX(${(1 - p).toFixed(4)})`;
      if (stageRef.current) stageRef.current.dataset.imminent = String(state.phase === "playing" && isImminent(p));
    },
    [reduced, stageHeight],
  );

  /* ------------------------------------------------------------ 연출 */
  const burst = useCallback(
    (doorIndex: number, seed: number) => {
      const stage = stageRef.current;
      const door = stage?.querySelector<HTMLElement>(`[data-testid="wall-door-${doorIndex}"]`);
      if (reduced || !stage || !door) return;
      const s = stage.getBoundingClientRect();
      const d = door.getBoundingClientRect();
      const x = d.left - s.left + d.width / 2;
      const y = d.top - s.top + d.height / 2;
      particleVectors(seed).forEach((v, i) => {
        const el = particleRefs.current[i];
        if (!el?.animate) return;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.animate(
          [
            { transform: "translate3d(-50%, -50%, 0) scale(1)", opacity: 1 },
            { transform: `translate3d(calc(-50% + ${v.dx}px), calc(-50% + ${v.dy}px), 0) scale(0.5) rotate(${v.rotate}deg)`, opacity: 0 },
          ],
          { duration: 560, delay: 50, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "both" },
        );
      });
    },
    [reduced],
  );

  const shake = useCallback(() => {
    if (reduced || !shakeRef.current?.animate) return;
    shakeRef.current.animate(
      [
        { transform: "translate3d(0, 0, 0)" },
        { transform: "translate3d(-5px, 0, 0)" },
        { transform: "translate3d(4px, 0, 0)" },
        { transform: "translate3d(-2px, 0, 0)" },
        { transform: "translate3d(0, 0, 0)" },
      ],
      { duration: 150, easing: "ease-out" },
    );
  }, [reduced]);

  /* ------------------------------------------------------------ 입력 */
  const input = useWallInput({
    getWallKey: () => `${stateRef.current.wall.serial}`,
    onAttempt: (text) => commit(stateRef.current, submitText(stateRef.current, text)),
    onSkipKey: () => {
      const s = stateRef.current;
      if (s.phase !== "crashing") return false;
      commit(s, skipCrash(s, rng));
      return true;
    },
  });
  const { resetForWall, focus } = input;

  /** 엔진 상태를 바꾸고, 이산 이벤트면 소리·연출·setState. 상태가 바뀌었으면 true */
  const onEvent = (prev: WallGameState, next: WallGameState) => {
    if (prev.phase === "playing" && next.phase === "passing" && next.lastPass) {
      playWallSound(next.lastPass.boss ? "boss" : "pass", next.combo);
      burst(next.lastPass.doorIndex, next.wall.serial);
    }
    if (prev.phase === "playing" && next.phase === "crashing") {
      playWallSound("crash");
      shake();
    }
    if (next.wall.serial !== prev.wall.serial) resetForWall();
    if (next.phase === "over" && prev.phase !== "over") onFinish(next);
  };
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  });

  function commit(prev: WallGameState, next: WallGameState): boolean {
    if (next === prev) return false;
    stateRef.current = next;
    if (next.version !== prev.version) {
      onEventRef.current(prev, next);
      setSnap(next);
    }
    return true;
  }
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });

  /* ------------------------------------------------------------ 게임 루프 */
  const paintRef = useRef(paint);
  useEffect(() => {
    paintRef.current = paint;
  }, [paint]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = clampDt(now - last);
      last = now;
      if (!document.hidden) {
        const prev = stateRef.current;
        const next = tick(prev, dt, rng);
        if (prev.phase === "playing" && next.phase === "playing" && imminentTicksCrossed(wallProgress(prev.wall), wallProgress(next.wall)) > 0) {
          playWallSound("tick");
        }
        commitRef.current(prev, next);
        paintRef.current(stateRef.current);
      }
      if (stateRef.current.phase !== "over") raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 새 벽이 나오면 원근 시작 위치를 바로 그린다(첫 프레임 전 깜빡임 방지)
  useLayoutEffect(() => {
    paint(stateRef.current);
  }, [snap.wall.serial, paint]);

  // 시작하자마자 입력창에 포커스(데스크톱). 모바일은 인트로의 시작 버튼 탭 제스처 안에서 이미 포커스를 넘긴다
  useEffect(() => {
    focus();
  }, [focus]);

  /* ------------------------------------------------------------ 그리기 */
  const { wall, phase } = snap;
  const match = matchDoors(phase === "playing" ? input.value : "", wall.doors);
  const lean = phase === "playing" ? leanDirection(match.aimedIndex, wall.doors.length) : 0;
  const passing = phase === "passing" && snap.lastPass !== null;
  const crash = phase === "crashing" || (phase === "over" && snap.crash) ? snap.crash : null;
  const characterState = crash ? "hit" : passing ? "win" : input.value ? "typing" : "idle";
  const boss = wall.question.boss;

  const containerStyle: CSSProperties | undefined = fixedLayout
    ? { top: area?.top ?? 0, height: area?.height ?? "100dvh", overscrollBehavior: "none" }
    : undefined;

  const handleStagePointer = (e: React.PointerEvent) => {
    // 입력창 포커스(키보드)를 잃지 않게 기본 동작을 막고 다시 포커스
    e.preventDefault();
    const s = stateRef.current;
    if (canSkipCrash(s)) commit(s, skipCrash(s, rng));
    focus();
  };

  return (
    <div
      data-testid="wall-play"
      data-mode={mode}
      className={
        fixedLayout
          ? "fixed inset-0 z-40 flex flex-col gap-2 overflow-hidden bg-bg px-3 pt-2 pb-2"
          : "mx-auto flex w-full max-w-3xl flex-col gap-3"
      }
      style={containerStyle}
    >
      {/* HUD */}
      <div className="flex h-8 shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 text-danger" role="img" aria-label={heartsLabel(snap.hearts, MAX_HEARTS)} data-testid="wall-hearts" data-hearts={snap.hearts}>
          {Array.from({ length: MAX_HEARTS }, (_, i) => (
            <HeartIcon key={i} filled={i < snap.hearts} className={`h-5 w-5 lg:h-6 lg:w-6 ${i < snap.hearts ? "" : "opacity-35"}`} />
          ))}
          {mode === "retry" && <span className="ml-1 font-hand text-sm text-muted">다시 도전</span>}
        </div>
        <p className="truncate font-hand text-base font-bold lg:text-lg" data-testid="wall-number">
          {wallNumberLabel(wall.number, boss)}
        </p>
        <div className="flex items-center gap-2">
          <p className="font-mono text-plain-sm font-bold tabular-nums" data-testid="wall-score">
            {snap.score}점
          </p>
          {snap.combo >= 2 && (
            <p className="font-hand text-sm font-bold text-fg" data-testid="wall-combo">
              콤보 {snap.combo}
            </p>
          )}
          <button type="button" onClick={onQuit} className={`rounded-md p-1 text-muted hover:text-fg ${focusRing}`} aria-label={WALL_COPY.quit}>
            <DoorIcon className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 무대 */}
      <div
        ref={stageRef}
        data-testid="wall-stage"
        data-phase={phase}
        data-imminent="false"
        onPointerDown={handleStagePointer}
        className="relative shrink-0 touch-manipulation overflow-hidden rounded-xl border-2 border-border bg-surface select-none"
        style={{ height: stageHeight }}
      >
        <div ref={shakeRef} className="absolute inset-0">
          {/* 원근 바닥: 소실점에서 퍼지는 연필 선 */}
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-border">
            <path d="M0 9 L100 9" stroke="currentColor" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
            <path
              d="M50 9 L-30 100 M50 9 L12 100 M50 9 L36 100 M50 9 L64 100 M50 9 L88 100 M50 9 L130 100"
              stroke="currentColor"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
          </svg>

          {/* 제한시간 막대 */}
          <div className="absolute inset-x-3 top-2 h-1.5 overflow-hidden rounded-full bg-border/50" aria-hidden>
            <div ref={timerRef} className="h-full origin-left rounded-full bg-accent will-change-transform" />
          </div>

          {/* 벽 아래 바닥 그림자 */}
          <div ref={shadowRef} aria-hidden className="wall-floor-shadow absolute left-1/2 h-3 w-[86%] max-w-[600px] rounded-[50%] will-change-transform" style={{ top: "calc(9% + 78px)" }} />

          {/* 다가오는 벽 */}
          <div
            key={wall.serial}
            ref={wallRef}
            data-testid="wall-current"
            data-boss={boss ? "true" : "false"}
            data-number={wall.number}
            className={`wall-appear absolute top-[9%] left-1/2 flex w-[95%] max-w-[640px] origin-top items-stretch will-change-transform ${passing ? "wall-burst" : ""}`}
          >
            <div aria-hidden className={`wall-side-left min-w-3 flex-1 rounded-l-md border-y-2 border-l-2 bg-surface ${boss ? "border-fg" : "border-border"}`} />
            <div className={`wall-doors flex shrink-0 items-stretch gap-1.5 border-y-2 px-1.5 py-1.5 lg:gap-3 lg:px-3 ${boss ? "border-fg bg-key" : "border-border bg-surface"}`}>
              {wall.doors.map((text, i) => {
                const d = match.doors[i];
                const typed = input.value.trim() !== "";
                const out = phase === "playing" && typed && !d.isCandidate;
                const torn = passing && snap.lastPass?.doorIndex === i;
                return (
                  <div
                    key={text}
                    data-testid={`wall-door-${i}`}
                    data-correct={text === wall.question.answer ? "true" : "false"}
                    data-text={text}
                    data-aimed={match.aimedIndex === i ? "true" : undefined}
                    className={`wall-door relative flex min-w-0 items-center justify-center overflow-hidden rounded-md border-2 bg-surface font-sans font-bold break-keep whitespace-nowrap text-fg ${
                      boss ? "px-2 pt-2 pb-3 text-[clamp(15px,4.2vw,20px)] lg:px-4 lg:text-[26px]" : "px-3 pt-2.5 pb-3.5 text-[22px] lg:px-5 lg:text-[30px]"
                    } ${out ? "opacity-45" : ""} ${match.aimedIndex === i ? "shadow-[0_3px_0_var(--color-accent)]" : ""} ${torn ? "wall-torn" : ""}`}
                  >
                    <span>{text}</span>
                    {/* 자모 연필 밑줄: 맞게 친 만큼 왼쪽 → 오른쪽 */}
                    <span
                      aria-hidden
                      className="absolute right-2 bottom-1.5 left-2 h-[3px] origin-left rounded-full bg-fg transition-transform duration-75"
                      style={{ transform: `scaleX(${phase === "playing" ? d.progress : 0})` }}
                    />
                    {out && <CrossIcon className="absolute inset-0 m-auto h-[70%] w-[70%] text-muted" />}
                    <span aria-hidden className="wall-flap wall-flap-left" />
                    <span aria-hidden className="wall-flap wall-flap-right" />
                  </div>
                );
              })}
            </div>
            <div aria-hidden className={`wall-side-right min-w-3 flex-1 rounded-r-md border-y-2 border-r-2 bg-surface ${boss ? "border-fg" : "border-border"}`} />
            {boss && (
              <div className="pointer-events-none absolute -top-6 -right-1 flex items-center gap-1 lg:-top-8">
                <span className="font-hand text-sm font-bold text-danger">{WALL_COPY.bossBadge}</span>
                <Image src={BOSS_STAMP_SRC} alt="" width={44} height={44} className="h-9 w-9 -rotate-12 lg:h-11 lg:w-11" />
              </div>
            )}
          </div>

          {/* 첫 벽 안내 */}
          {wall.number === 1 && phase === "playing" && mode === "normal" && (
            <p className="absolute inset-x-0 bottom-[34%] text-center font-hand text-base text-muted">{WALL_COPY.firstWallHint}</p>
          )}

          {/* 주인공 */}
          <div className="absolute bottom-1 left-1/2 w-16 -translate-x-1/2 lg:bottom-3 lg:w-24">
            <div
              className="transition-transform duration-150 ease-out"
              style={{ transform: reduced ? `translate3d(${lean * 10}px, 0, 0)` : `translate3d(${lean * 18}px, 0, 0) rotate(${lean * 9}deg)` }}
              data-testid="wall-character"
              data-lean={lean}
            >
              <KeycapCharacter state={characterState} character={character} keystrokes={input.value.length} name={characterById(character).label} />
            </div>
          </div>

          {/* 통과 점수 */}
          {passing && snap.lastPass && (
            <div key={`pass-${wall.serial}`} className="wall-pop pointer-events-none absolute inset-x-0 bottom-[30%] flex flex-col items-center gap-0.5">
              <p className="font-mono text-plain-lg font-bold text-fg tabular-nums">+{snap.lastPass.points}</p>
              {snap.lastPass.timing && <p className="font-hand text-lg font-bold text-fg">{timingLabel(snap.lastPass.timing)}</p>}
            </div>
          )}
          {passing && snap.lastPass?.boss && (
            <div key={`boss-${wall.serial}`} className="pointer-events-none absolute top-[18%] right-[8%] flex flex-col items-center">
              <Image src={BOSS_STAMP_SRC} alt="" width={84} height={84} className="stamp-press h-16 w-16 lg:h-20 lg:w-20" />
              <p className="font-hand text-sm font-bold text-danger">{snap.lastPass.healed ? "하트 +1" : `+${snap.lastPass.heartBonus}점`}</p>
            </div>
          )}

          {/* 종이 조각·연필 가루: DOM 고정 풀(10개 재사용) */}
          {Array.from({ length: PARTICLE_POOL_SIZE }, (_, i) => (
            <span
              key={i}
              ref={(el) => {
                particleRefs.current[i] = el;
              }}
              aria-hidden
              className={`pointer-events-none absolute opacity-0 ${i % 3 === 0 ? "h-1.5 w-1.5 rounded-full bg-muted" : "h-3 w-2.5 rounded-[2px] border border-fg/60 bg-surface"}`}
            />
          ))}
        </div>

        {/* 충돌 피드백 */}
        {crash && (
          <SketchPanel
            key={`crash-${crash.question.id}-${wall.serial}`}
            data-testid="wall-crash-feedback"
            data-final={crash.final ? "true" : "false"}
            role="status"
            aria-live="polite"
            className="wall-appear absolute inset-x-3 top-6 flex flex-col items-center gap-1 px-3 py-2.5 text-center lg:inset-x-16 lg:top-10 lg:gap-2 lg:py-4"
          >
            <p className="font-hand text-lg font-bold text-danger lg:text-2xl">{crashHeadline(crash)}</p>
            <p className="flex flex-wrap items-baseline justify-center gap-x-2 font-sans">
              <span className="text-plain-sm text-muted">{WALL_COPY.correctLabel}</span>
              <strong className="text-plain-xl font-bold lg:text-plain-2xl" data-testid="wall-crash-answer">
                {crash.question.answer}
              </strong>
              {crash.typed && <s className="text-plain-base text-muted">{crash.typed}</s>}
            </p>
            <p className="font-sans text-plain-sm break-keep text-fg lg:text-plain-base">{crash.question.rule}</p>
            {!crash.final && <p className="wall-skip-hint font-hand text-sm text-muted">{WALL_COPY.skipHint}</p>}
          </SketchPanel>
        )}

        {phase === "playing" && match.dead && (
          <p className="pointer-events-none absolute right-2 bottom-1 left-[56%] text-right font-hand text-sm leading-tight text-muted lg:left-auto">
            {WALL_COPY.deadHint}
          </p>
        )}
      </div>

      {/* 입력창: 18px 글자(iOS 확대 방지), 키보드 바로 위 */}
      <input
        {...input.inputProps}
        data-testid="wall-input"
        aria-label={WALL_COPY.inputLabel}
        placeholder={WALL_COPY.inputPlaceholder}
        aria-invalid={match.dead || undefined}
        className={`paper-field h-12 w-full shrink-0 px-4 font-sans text-[18px] outline-none lg:h-14 lg:text-plain-xl ${match.dead ? "border-danger" : ""}`}
      />
      {mode === "retry" && !fixedLayout && <p className="text-center text-sm text-muted">{WALL_COPY.practiceNote}</p>}
    </div>
  );
}
