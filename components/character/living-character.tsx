"use client";

import Image from "next/image";
import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { characterById, type CharacterId } from "@/lib/characters";
import {
  CHARACTER_EYES,
  approach,
  blinkAmount,
  blinkDuration,
  clampPupil,
  idleGaze,
  isDoubleBlink,
  lookOffset,
  nextBlinkDelay,
  type EyeSpec,
} from "@/lib/mascot/motion";

const IDLE_AFTER_MS = 2600;
const IDLE_STEP_MIN_MS = 1400;
const IDLE_STEP_MAX_MS = 3200;

interface EyeNodes {
  pupil: SVGGElement | null;
  lid: SVGRectElement | null;
}

function Eye({ spec, eyes, side, register }: { spec: EyeSpec; eyes: { lid: string; ink: string }; side: "l" | "r"; register: (side: "l" | "r", nodes: EyeNodes) => void }) {
  const clipId = "eye-clip-" + useId().replace(/[^a-zA-Z0-9_-]/g, "") + "-" + side;
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <circle cx={spec.cx} cy={spec.cy} r={spec.r} />
        </clipPath>
      </defs>
      {/* 흰자 + 잉크 테두리 (PNG 눈을 덮는다) */}
      <circle cx={spec.cx} cy={spec.cy} r={spec.r + 0.55} fill={eyes.ink} />
      <circle cx={spec.cx} cy={spec.cy} r={spec.r} fill="#fdfdf9" />
      <g clipPath={"url(#" + clipId + ")"}>
        <g ref={(el) => register(side, { pupil: el, lid: null })} className="mascot-pupil">
          <circle cx={spec.px} cy={spec.py} r={spec.pr} fill="#171412" />
          <circle cx={spec.px + spec.pr * 0.38} cy={spec.py - spec.pr * 0.4} r={spec.pr * 0.3} fill="#ffffff" />
        </g>
        {/* 눈꺼풀: 위에서 내려온다 */}
        <rect
          ref={(el) => register(side, { pupil: null, lid: el })}
          className="mascot-lid"
          x={spec.cx - spec.r - 0.5}
          y={spec.cy - spec.r - 0.6}
          width={spec.r * 2 + 1}
          height={spec.r * 2 + 1.2}
          fill={eyes.lid}
          stroke={eyes.ink}
          strokeWidth={0.9}
          style={{ transform: "scaleY(0)", transformOrigin: "center top", transformBox: "fill-box" }}
        />
      </g>
    </g>
  );
}

/**
 * 살아 있는 키캡 캐릭터: PNG 위에 SVG 눈을 덧그려
 * - 데스크톱: 눈동자가 마우스를 따라간다(부드럽게, 눈 안에서만)
 * - 마우스가 멈추거나 모바일: 가끔 두리번거린다
 * - 2.5~6초마다 깜빡임(가끔 두 번)
 * - 숨쉬듯 살짝 늘었다 줄고, 누르거나 탭하면 말랑하게 눌린다
 * 매 프레임 React 를 다시 그리지 않고 ref 로 SVG 속성·CSS 변수만 바꾼다.
 * prefers-reduced-motion 이면 모두 멈춘다. 나중에 움직이는 그림이 오면 이 컴포넌트만 바꾸면 된다.
 */
export function LivingCharacter({
  id,
  alt,
  sizes,
  priority = false,
  interactive = true,
  eyes: showEyes = true,
}: {
  id: CharacterId;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** 누르면 말랑 */
  interactive?: boolean;
  eyes?: boolean;
}) {
  const character = characterById(id);
  const eyes = CHARACTER_EYES[id];
  const root = useRef<HTMLDivElement>(null);
  const nodes = useRef<{ l: EyeNodes; r: EyeNodes }>({ l: { pupil: null, lid: null }, r: { pupil: null, lid: null } });
  const squishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const register = (side: "l" | "r", part: EyeNodes) => {
    if (part.pupil) nodes.current[side].pupil = part.pupil;
    if (part.lid) nodes.current[side].lid = part.lid;
  };

  useEffect(() => {
    const el = root.current;
    if (!el || typeof window === "undefined") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (reduce.matches) return;

    let frame = 0;
    let last = performance.now();
    let cursor: { x: number; y: number } | null = null;
    let lastMove = -Infinity;
    let gaze = { x: 0, y: 0 };
    let idleTarget = { x: 0, y: 0 };
    let nextIdle = performance.now() + 1200;
    let blinkStart = -Infinity;
    let blinkDouble = false;
    let nextBlink = performance.now() + nextBlinkDelay(Math.random());

    const setPupils = (x: number, y: number) => {
      for (const side of ["l", "r"] as const) {
        nodes.current[side].pupil?.setAttribute("transform", "translate(" + x.toFixed(3) + " " + y.toFixed(3) + ")");
      }
    };
    const setLids = (amount: number) => {
      for (const side of ["l", "r"] as const) {
        nodes.current[side].lid?.style.setProperty("transform", "scaleY(" + amount.toFixed(3) + ")");
      }
    };

    const tick = (now: number) => {
      const dt = now - last;
      last = now;

      // 시선 목표
      let target: { x: number; y: number };
      const following = fine.matches && cursor !== null && now - lastMove < IDLE_AFTER_MS;
      if (following && cursor) {
        const rect = el.getBoundingClientRect();
        target = lookOffset(cursor, { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.32 });
      } else {
        if (now >= nextIdle) {
          idleTarget = idleGaze(Math.random(), Math.random());
          nextIdle = now + IDLE_STEP_MIN_MS + Math.random() * (IDLE_STEP_MAX_MS - IDLE_STEP_MIN_MS);
        }
        target = idleTarget;
      }
      gaze = clampPupil({ x: approach(gaze.x, target.x, dt, 110), y: approach(gaze.y, target.y, dt, 110) });
      setPupils(gaze.x, gaze.y);

      // 깜빡임
      if (now >= nextBlink && blinkStart === -Infinity) {
        blinkStart = now;
        blinkDouble = isDoubleBlink(Math.random());
      }
      if (blinkStart !== -Infinity) {
        const elapsed = now - blinkStart;
        setLids(blinkAmount(elapsed, blinkDouble));
        if (elapsed >= blinkDuration(blinkDouble)) {
          blinkStart = -Infinity;
          nextBlink = now + nextBlinkDelay(Math.random());
          setLids(0);
        }
      }
      frame = window.requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cursor = { x: e.clientX, y: e.clientY };
      lastMove = performance.now();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const squish = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("mascot-squish");
    void el.offsetWidth;
    el.classList.add("mascot-squish");
    if (squishTimer.current) clearTimeout(squishTimer.current);
    squishTimer.current = setTimeout(() => el.classList.remove("mascot-squish"), 480);
  };

  useEffect(() => () => {
    if (squishTimer.current) clearTimeout(squishTimer.current);
  }, []);


  return (
    <div ref={root} className="mascot relative h-full w-full" onPointerDown={squish}>
      <div className="mascot-body relative h-full w-full">
        <Image src={character.src} alt={alt} fill priority={priority} sizes={sizes} className="object-contain" draggable={false} />
        {showEyes && (
          <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
            <Eye spec={eyes.left} eyes={eyes} side="l" register={register} />
            <Eye spec={eyes.right} eyes={eyes} side="r" register={register} />
          </svg>
        )}
      </div>
    </div>
  );
}
