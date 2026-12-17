"use client";

import Image from "next/image";
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { characterById, type CharacterId } from "@/lib/characters";

/**
 * 살아 있는 키캡 캐릭터:
 * - 숨쉬듯 살짝 늘었다 줄고(globals.css .mascot-body), 누르거나 탭하면 말랑하게 눌린다
 * - 눈 깜빡임은 덧그린 눈이 장난감처럼 보여서 뺐다. 나중에 캐릭터 그림을 만들 때 자연스러운 깜빡임을 넣는다.
 * prefers-reduced-motion 이면 멈춘다.
 */
export function LivingCharacter({
  id,
  alt,
  sizes,
  priority = false,
  interactive = true,
}: {
  id: CharacterId;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** 누르면 말랑 */
  interactive?: boolean;
}) {
  const character = characterById(id);
  const root = useRef<HTMLDivElement>(null);
  const squishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(
    () => () => {
      if (squishTimer.current) clearTimeout(squishTimer.current);
    },
    [],
  );

  return (
    <div ref={root} className="mascot relative h-full w-full" onPointerDown={squish}>
      <div className="mascot-body relative h-full w-full">
        <Image src={character.src} alt={alt} fill priority={priority} sizes={sizes} className="object-contain" draggable={false} />
      </div>
    </div>
  );
}
