"use client";

import Image from "next/image";
import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { focus } from "@/components/ui";
import { initialTapGate, tapStep, type TapGate, type TapInput } from "@/lib/character/tap";
import { characterById, type CharacterId } from "@/lib/characters";

/**
 * 살아 있는 키캡 캐릭터:
 * - 숨쉬듯 살짝 늘었다 줄고(globals.css .mascot-body), 누르거나 탭하면 말랑하게 눌린다
 * - 눈 깜빡임은 덧그린 눈이 장난감처럼 보여서 뺐다. 나중에 캐릭터 그림을 만들 때 자연스러운 깜빡임을 넣는다.
 * - onTap 을 주면 키보드로도 누를 수 있는 버튼(<button>, tapLabel 이 이름)이 되고, 누를 때마다 onTap 을 부른다.
 *   포인터는 pointerdown, 키보드는 Enter·Space 를 누를 때(판정은 lib/character/tap.ts).
 * prefers-reduced-motion 이면 움직임만 멈춘다(onTap 은 그대로 부른다).
 */
export function LivingCharacter({
  id,
  alt,
  sizes,
  priority = false,
  interactive = true,
  onTap,
  tapLabel,
}: {
  id: CharacterId;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** 누르면 말랑 */
  interactive?: boolean;
  /** 누를 때마다(예: 키 소리). 주면 버튼이 된다 */
  onTap?: () => void;
  /** 버튼 이름(onTap 이 있을 때). 예: "내 캐릭터 미음이 누르기" */
  tapLabel?: string;
}) {
  const character = characterById(id);
  const root = useRef<HTMLElement | null>(null);
  const squishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gate = useRef<TapGate>(initialTapGate);

  const squish = () => {
    const el = root.current;
    if (!interactive || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("mascot-squish");
    void el.offsetWidth;
    el.classList.add("mascot-squish");
    if (squishTimer.current) clearTimeout(squishTimer.current);
    squishTimer.current = setTimeout(() => el.classList.remove("mascot-squish"), 480);
  };

  const handle = (input: TapInput) => {
    const step = tapStep(gate.current, input);
    gate.current = step.gate;
    if (!step.fire) return;
    squish();
    onTap?.();
  };

  useEffect(
    () => () => {
      if (squishTimer.current) clearTimeout(squishTimer.current);
    },
    [],
  );

  const body = (
    <span className="mascot-body relative block h-full w-full">
      <Image src={character.src} alt={onTap ? "" : alt} fill priority={priority} sizes={sizes} className="object-contain" draggable={false} />
    </span>
  );

  if (onTap) {
    return (
      <button
        ref={(el) => {
          root.current = el;
        }}
        type="button"
        aria-label={tapLabel ?? alt}
        className={`mascot relative block h-full w-full cursor-pointer touch-manipulation select-none rounded-2xl ${focus}`}
        onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => handle({ kind: "pointerdown", pointerType: e.pointerType, button: e.button })}
        onKeyDown={(e: ReactKeyboardEvent<HTMLButtonElement>) => {
          if (e.nativeEvent.isComposing) return;
          handle({ kind: "keydown", key: e.key, repeat: e.repeat });
        }}
        onClick={(e: ReactMouseEvent<HTMLButtonElement>) => handle({ kind: "click", detail: e.detail })}
        onBlur={() => handle({ kind: "blur" })}
      >
        {body}
      </button>
    );
  }

  return (
    <div
      ref={(el) => {
        root.current = el;
      }}
      className="mascot relative h-full w-full"
      onPointerDown={(e) => handle({ kind: "pointerdown", pointerType: e.pointerType, button: e.button })}
    >
      {body}
    </div>
  );
}
