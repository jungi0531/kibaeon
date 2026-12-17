"use client";

/**
 * 움직이는 키캡 캐릭터(SVG 부위 + Motion 스프링).
 *
 * 층(바깥 → 안):
 *   stage  : 상태 자세(발바닥 기준, 선언형 스프링)
 *   action : 한 번씩 하는 동작(맞음 흔들기, 승리 점프·깡충, 명령형)
 *     legs
 *     breath : 숨쉬기 반복(몸통 아래 기준)
 *       tap  : 키마다 살짝 눌림
 *         뒤쪽 팔 · 몸 · 얼굴(입·눈·눈물) · 앞쪽 타이핑 팔
 *     맞음 표시
 *
 * - 무엇을 그릴지(눈·팔·눈물·자세)와 어떤 움직임을 켤지는 lib/character/pose.ts 의 순수 함수가 정한다.
 * - 반복·일회성 움직임은 모두 effect 에서 시작한다. 렌더 결과(animate 목표값)는 동작 줄이기 설정과 무관해
 *   서버·클라이언트가 같다(하이드레이션 불일치 없음). 동작 줄이기는 transition 과 effect 에서만 본다.
 * - 동작 줄이기: 반복·튀기·흔들기·깜빡임 없이 상태의 정지 자세만(짧은 페이드만).
 */
import { AnimatePresence, motion, useAnimate, useReducedMotion, type AnimationOptions, type AnimationPlaybackControls } from "motion/react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { CharacterId } from "@/lib/characters";
import { blinkTimeline, nextBlink } from "@/lib/character/blink";
import {
  armTransform,
  eyesToShow,
  legTransform,
  motionPlan,
  poseForState,
  poseTransition,
  type CharacterState,
  type Side,
} from "@/lib/character/pose";
import { tapSide } from "@/lib/character/typing-tap";
import { MIRROR, PIVOT, VIEWBOX } from "./geometry";
import { Arm, BlinkEyes, DizzyEye, DizzyMarks, HappyEyes, KeycapBody, Leg, MOUTHS, OpenEyes, PivotBox, SadEyes, Tear, TypingArm } from "./parts";

const STATE_LABEL: Record<CharacterState, string> = {
  idle: "가만히 숨 쉬는 중",
  typing: "타자 치는 중",
  hit: "맞아서 어질어질",
  win: "이겨서 신난 중",
  lose: "져서 눈물 글썽",
};

const SIDES: readonly Side[] = ["left", "right"];

/* ------------------------------------------------------------------ 움직임 값(모듈 상수: effect 의존성이 흔들리지 않게) */

const REST = { x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1 };
const SNAP = { duration: 0 } as const;
const SETTLE = { type: "spring", stiffness: 420, damping: 16 } as const;
const BOUNCY = { type: "spring", stiffness: 520, damping: 11 } as const;

const BREATH = { scaleY: [1, 1.022, 1], scaleX: [1, 0.99, 1] };

const HIT_SHAKE = {
  x: [0, -20, 16, -11, 7, -3, 0],
  rotate: [0, -4, 3, -2, 1, 0],
  scaleY: [1, 0.82, 1.08, 0.96, 1],
  scaleX: [1, 1.14, 0.95, 1.02, 1],
};

const HOP = {
  y: [0, 0, -30, 0, 0],
  scaleY: [1, 0.92, 1.06, 0.93, 1],
  scaleX: [1, 1.06, 0.96, 1.05, 1],
};
const HOP_TIMING: AnimationOptions = {
  duration: 0.9,
  times: [0, 0.16, 0.5, 0.8, 1],
  ease: ["easeOut", "easeOut", "easeIn", "easeOut"],
  repeat: Infinity,
  repeatDelay: 0.45,
};

const TEAR_DRIP = {
  y: [0, 0, 40, 48],
  opacity: [0, 1, 1, 0],
  scale: [0.3, 1, 1, 0.85],
};
const TEAR_TIMING: AnimationOptions = { duration: 2.6, times: [0, 0.16, 0.86, 1], ease: "easeIn", repeat: Infinity, repeatDelay: 0.35 };

/* ------------------------------------------------------------------ 훅 */

/** 무작위 깜빡임(2~6초, 가끔 두 번). 꺼져 있으면 언제나 뜬 눈 */
function useBlink(enabled: boolean): boolean {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const schedule = () => {
      const plan = nextBlink(Math.random);
      timers.push(
        setTimeout(() => {
          const steps = blinkTimeline(plan.count);
          for (const step of steps) timers.push(setTimeout(() => setClosed(step.closed), step.atMs));
          timers.push(setTimeout(schedule, (steps.at(-1)?.atMs ?? 0) + 1));
        }, plan.delayMs),
      );
    };
    schedule();
    return () => {
      timers.forEach(clearTimeout);
      setClosed(false);
    };
  }, [enabled]);
  return enabled && closed;
}

type AnimateFn = ReturnType<typeof useAnimate>[1];

/** 한 요소에 반복 움직임을 켜고, 꺼지면 스프링으로 제자리 */
function useLoop(
  animate: AnimateFn,
  ref: RefObject<SVGGElement | null>,
  enabled: boolean,
  start: (el: SVGGElement) => AnimationPlaybackControls,
  rest: Record<string, number>,
  reduced: boolean,
) {
  // start·rest 는 모듈 상수 또는 같은 값의 새 함수라 의존성에서 뺀다(켜짐 여부만 본다)
  const startRef = useRef(start);
  const restRef = useRef(rest);
  useEffect(() => {
    startRef.current = start;
    restRef.current = rest;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const controls = enabled ? startRef.current(el) : animate(el, restRef.current, reduced ? SNAP : SETTLE);
    return () => controls.stop();
  }, [animate, ref, enabled, reduced]);
}

/* ------------------------------------------------------------------ 컴포넌트 */

export interface KeycapCharacterProps {
  state: CharacterState;
  /** 입 글자(ㅁ·ㅇ·ㅅ). 지금은 ㅁ 만 원화대로 그렸다 */
  character?: CharacterId;
  /** 지금까지 친 키 수. 늘어날 때마다 팔을 번갈아 한 번 두드린다(타이핑 상태일 때) */
  keystrokes?: number;
  /** 지금까지 맞은 횟수. 맞는 중에 늘어나면 흔들림을 처음부터 다시 한다 */
  hits?: number;
  className?: string;
  /** 화면 읽기용 이름 */
  name?: string;
}

export function KeycapCharacter({ state, character = "mieum", keystrokes = 0, hits = 0, className = "", name = "미음이" }: KeycapCharacterProps) {
  const reduced = useReducedMotion() ?? false;
  const pose = poseForState(state);
  const plan = motionPlan(state, reduced);
  const blinking = useBlink(plan.blink);
  const eyes = eyesToShow(pose.eyes, blinking);
  const Mouth = MOUTHS[character];

  const [scope, animate] = useAnimate<SVGSVGElement>();
  const actionRef = useRef<SVGGElement>(null);
  const breathRef = useRef<SVGGElement>(null);
  const tapRef = useRef<SVGGElement>(null);
  const tearRef = useRef<SVGGElement>(null);
  const dizzyLeftRef = useRef<SVGGElement>(null);
  const dizzyRightRef = useRef<SVGGElement>(null);
  const tapLeftRef = useRef<SVGGElement>(null);
  const tapRightRef = useRef<SVGGElement>(null);

  const bodyT = poseTransition("body", reduced);
  const limbT = poseTransition("limb", reduced);
  const fadeT = poseTransition("fade", reduced);

  // 숨쉬기(패배는 더 느린 한숨)
  useLoop(
    animate,
    breathRef,
    plan.breathe,
    (el) => animate(el, BREATH, { duration: state === "lose" ? 4.4 : 3.2, ease: "easeInOut", repeat: Infinity }),
    { scaleX: 1, scaleY: 1 },
    reduced,
  );

  // 눈물: 맺혔다가 볼을 타고 흘러내림 반복
  useLoop(animate, tearRef, plan.tearSlide, (el) => animate(el, TEAR_DRIP, TEAR_TIMING), { y: 0, opacity: 1, scale: 1 }, reduced);

  // 어지러운 눈: 각자 가운데에서 빙글
  useLoop(
    animate,
    dizzyLeftRef,
    plan.dizzySpin,
    (el) => animate(el, { rotate: [0, 360] }, { duration: 1.1, ease: "linear", repeat: Infinity }),
    { rotate: 0 },
    reduced,
  );
  useLoop(
    animate,
    dizzyRightRef,
    plan.dizzySpin,
    (el) => animate(el, { rotate: [0, -360] }, { duration: 1.3, ease: "linear", repeat: Infinity }),
    { rotate: 0 },
    reduced,
  );

  // 한 번씩 하는 동작: 맞음 흔들기, 승리 점프 → 깡충 반복
  useEffect(() => {
    const el = actionRef.current;
    if (!el) return;
    let alive = true;
    let current: AnimationPlaybackControls | null = null;
    const run = async (steps: Array<() => AnimationPlaybackControls>) => {
      for (const step of steps) {
        if (!alive) return;
        current = step();
        await current;
      }
    };

    if (plan.shake) {
      void run([
        () => animate(el, HIT_SHAKE, { duration: 0.6, ease: "easeOut" }),
        () => animate(el, REST, SETTLE),
      ]);
    } else if (plan.jump) {
      void run([
        // 예비 동작: 쪼그려 모은다
        () => animate(el, { y: 6, scaleY: 0.84, scaleX: 1.12, x: 0, rotate: 0 }, { duration: 0.16, ease: "easeOut" }),
        // 도약: 위로 늘어나며 뜬다
        () => animate(el, { y: -92, scaleY: 1.1, scaleX: 0.92 }, { duration: 0.28, ease: [0.15, 0.75, 0.35, 1] }),
        // 떨어짐
        () => animate(el, { y: 0, scaleY: 1.04, scaleX: 0.97 }, { duration: 0.22, ease: "easeIn" }),
        // 착지 찌그러짐 → 출렁이며 복원
        () => animate(el, { scaleY: 0.86, scaleX: 1.1 }, { duration: 0.07, ease: "easeOut" }),
        () => animate(el, { scaleY: 1, scaleX: 1 }, BOUNCY),
        () => animate(el, HOP, HOP_TIMING),
      ]);
    } else {
      current = animate(el, REST, reduced ? SNAP : SETTLE);
    }
    return () => {
      alive = false;
      current?.stop();
    };
  }, [animate, plan.shake, plan.jump, reduced, hits]);

  // 키 하나마다: 번갈아 팔 두드리기 + 몸 살짝 눌림
  const lastKeystrokes = useRef(keystrokes);
  useEffect(() => {
    const prev = lastKeystrokes.current;
    lastKeystrokes.current = keystrokes;
    if (keystrokes <= prev || !plan.tapBounce) return;
    const arm = (tapSide(keystrokes) === "left" ? tapLeftRef : tapRightRef).current;
    const body = tapRef.current;
    // 빨리 연달아 쳐도 멈추지 않는다: 같은 값을 움직이는 다음 애니메이션이 현재 위치에서 이어받는다
    if (arm) void animate(arm, { y: 14, rotate: -6 }, { duration: 0.06, ease: "easeOut" }).then(() => animate(arm, { y: 0, rotate: 0 }, BOUNCY));
    if (body) void animate(body, { scaleY: 0.975, scaleX: 1.012, y: 2 }, { duration: 0.06, ease: "easeOut" }).then(() => animate(body, { scaleY: 1, scaleX: 1, y: 0 }, BOUNCY));
  }, [keystrokes, plan.tapBounce, animate]);

  const pivotBody = <PivotBox x={PIVOT.feet.x} y={PIVOT.feet.y} r={800} />;
  const pivotTorso = <PivotBox x={PIVOT.bodyBottom.x} y={PIVOT.bodyBottom.y} r={700} />;

  const mirrored = (side: Side, node: ReactNode) => (side === "right" ? <g transform={MIRROR}>{node}</g> : node);

  return (
    <svg
      ref={scope}
      viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
      role="img"
      aria-label={`${name}: ${STATE_LABEL[state]}`}
      className={`block h-auto w-full overflow-visible ${className}`}
    >
      <motion.g initial={false} animate={{ ...pose.body }} transition={bodyT}>
        {pivotBody}
        <motion.g ref={actionRef} initial={false}>
          {pivotBody}

          {SIDES.map((side) => (
            <g key={`leg-${side}`}>
              {mirrored(
                side,
                <motion.g initial={false} animate={legTransform(state, side)} transition={limbT}>
                  <PivotBox x={PIVOT.hip.x} y={PIVOT.hip.y} r={200} />
                  <Leg />
                </motion.g>,
              )}
            </g>
          ))}

          <motion.g ref={breathRef} initial={false}>
            {pivotTorso}
            <motion.g ref={tapRef} initial={false}>
              {pivotTorso}

              {SIDES.map((side) => {
                const t = armTransform(pose.arms, side);
                return (
                  <g key={`arm-${side}`}>
                    {mirrored(
                      side,
                      <motion.g
                        initial={false}
                        animate={{ rotate: t.rotate, x: t.x, y: t.y, opacity: t.visible ? 1 : 0 }}
                        transition={{ ...limbT, opacity: fadeT }}
                      >
                        <PivotBox x={PIVOT.shoulder.x} y={PIVOT.shoulder.y} r={260} />
                        <Arm />
                      </motion.g>,
                    )}
                  </g>
                );
              })}

              <KeycapBody />

              <motion.g initial={false} animate={{ y: pose.face.y }} transition={bodyT}>
                <Mouth />
                <Eyes eyes={eyes} blinking={blinking} reduced={reduced} leftDizzyRef={dizzyLeftRef} rightDizzyRef={dizzyRightRef} />
                <AnimatePresence initial={false}>
                  {pose.tear && (
                    <motion.g
                      key="tear"
                      initial={{ opacity: 0, scale: reduced ? 1 : 0.3 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: reduced ? 1 : 0.5 }}
                      transition={fadeT}
                    >
                      <PivotBox x={PIVOT.tear.x} y={PIVOT.tear.y} r={60} />
                      <motion.g ref={tearRef} initial={false}>
                        <PivotBox x={PIVOT.tear.x} y={PIVOT.tear.y} r={60} />
                        <Tear />
                      </motion.g>
                    </motion.g>
                  )}
                </AnimatePresence>
              </motion.g>

              {SIDES.map((side) => {
                const typing = pose.arms === "typing";
                return (
                  <g key={`typing-arm-${side}`}>
                    {mirrored(
                      side,
                      <motion.g
                        initial={false}
                        animate={{ opacity: typing ? 1 : 0, scale: typing ? 1 : 0.55, rotate: typing ? 0 : 18 }}
                        transition={{ ...limbT, opacity: fadeT }}
                        style={{ pointerEvents: "none" }}
                      >
                        <PivotBox x={PIVOT.typingShoulder.x} y={PIVOT.typingShoulder.y} r={240} />
                        <motion.g ref={side === "left" ? tapLeftRef : tapRightRef} initial={false}>
                          <PivotBox x={PIVOT.typingShoulder.x} y={PIVOT.typingShoulder.y} r={240} />
                          <TypingArm />
                        </motion.g>
                      </motion.g>,
                    )}
                  </g>
                );
              })}
            </motion.g>
          </motion.g>

          <AnimatePresence initial={false}>
            {state === "hit" && (
              <motion.g
                key="dizzy-marks"
                initial={{ opacity: 0, scale: reduced ? 1 : 0.4, y: reduced ? 0 : 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: reduced ? 1 : 0.7 }}
                transition={fadeT}
              >
                <PivotBox x={508} y={230} r={260} />
                <DizzyMarks />
              </motion.g>
            )}
          </AnimatePresence>
        </motion.g>
      </motion.g>
    </svg>
  );
}

/** 눈: 종류가 바뀌면 톡 튀어나오며 바뀌고, 깜빡임은 뜬 눈을 납작하게 눌러 선으로 만든다 */
function Eyes({
  eyes,
  blinking,
  reduced,
  leftDizzyRef,
  rightDizzyRef,
}: {
  eyes: ReturnType<typeof eyesToShow>;
  blinking: boolean;
  reduced: boolean;
  leftDizzyRef: RefObject<SVGGElement | null>;
  rightDizzyRef: RefObject<SVGGElement | null>;
}) {
  const kind = eyes === "blink" ? "open" : eyes;
  const swap = poseTransition("fade", reduced);
  const blinkT = reduced ? SNAP : ({ duration: 0.05, ease: "easeOut" } as const);
  const lineT = blinking && !reduced ? { duration: 0, delay: 0.04 } : SNAP;
  const pivot = <PivotBox x={PIVOT.eyes.x} y={PIVOT.eyes.y} r={140} />;

  return (
    <AnimatePresence initial={false}>
      <motion.g
        key={kind}
        initial={{ opacity: 0, scaleY: reduced ? 1 : 0.2 }}
        animate={{ opacity: 1, scaleY: 1 }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0.1 : 0.08 } }}
        transition={swap}
      >
        {pivot}
        {kind === "open" && (
          <>
            <motion.g initial={false} animate={{ scaleY: blinking ? 0.08 : 1 }} transition={blinkT}>
              {pivot}
              <OpenEyes />
            </motion.g>
            {/* 감은 선은 눈이 거의 납작해졌을 때 톡 나타나고, 뜰 때는 바로 사라진다(겹쳐 보이는 눈꺼풀 없음) */}
            <motion.g initial={false} animate={{ opacity: blinking ? 1 : 0 }} transition={lineT}>
              <BlinkEyes />
            </motion.g>
          </>
        )}
        {kind === "happy" && <HappyEyes />}
        {kind === "sad" && <SadEyes />}
        {kind === "dizzy" &&
          ([0, 1] as const).map((i) => (
            <motion.g key={i} ref={i === 0 ? leftDizzyRef : rightDizzyRef} initial={false}>
              <PivotBox x={i === 0 ? PIVOT.leftEye.x : PIVOT.rightEye.x} y={PIVOT.leftEye.y} r={60} />
              <DizzyEye index={i} />
            </motion.g>
          ))}
      </motion.g>
    </AnimatePresence>
  );
}
