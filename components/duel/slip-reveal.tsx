"use client";

/**
 * 시리즈 결과의 오타 명장면: 두 사람의 오타 하나씩 나란히(모바일은 위아래).
 * 상대 것이 아직 안 왔으면 잠깐 기다리는 중, SLIP_WAIT_MS 가 지나면 받은 것(없으면 깔끔)으로.
 * 놀리지 않고 따뜻하게. 화면에만 보이고 어디에도 저장하지 않는다.
 */
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import type { DuelState } from "@/lib/duel/machine";
import { SLIP_WAIT_MS, slipCards, type SlipCard } from "@/lib/duel/view";
import { PlayerName } from "./player-name";

const NOTE: Record<NonNullable<SlipCard["slip"]>["kind"], string> = {
  hanyeong: "한글로 치려던 마음은 전해졌어요",
  word: "누구나 한 번쯤 미끄러져요",
  erased: "알아채고 바로 고쳤어요",
};

export function SlipReveal({ state }: { state: DuelState }) {
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaitedOut(true), SLIP_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const reduce = useReducedMotion() === true;
  const cards = slipCards(state, waitedOut);

  return (
    <section aria-labelledby="slip-title" className="flex flex-col gap-3 lg:gap-4">
      <div className="flex flex-col gap-0.5">
        <h3 id="slip-title" className={`${titleClass} text-2xl lg:text-4xl`}>
          오타 명장면
        </h3>
        <p className="text-sm text-muted lg:text-base">이번 대결에서 손끝이 남긴 한 장면이에요.</p>
      </div>
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-6">
        {cards.map((card, i) => (
          <SketchPanel as="li" key={card.playerId} className="flex min-h-36 flex-col gap-2 p-4 lg:min-h-48 lg:gap-3 lg:p-6" aria-busy={card.status === "pending"}>
            <span className="text-sm text-muted lg:text-base">
              <PlayerName name={card.name} isMe={card.isMe} />
            </span>
            {/* 상태가 바뀔 때(기다리는 중 → 장면) 살짝 떠오른다. 움직임 줄이기면 바로 */}
            <motion.div
              key={card.status}
              className="flex flex-1 flex-col gap-2"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: reduce ? 0 : i * 0.15, ease: "easeOut" }}
            >
              <SlipBody card={card} />
            </motion.div>
          </SketchPanel>
        ))}
      </ul>
    </section>
  );
}

function SlipBody({ card }: { card: SlipCard }) {
  switch (card.status) {
    case "pending":
      return <p className="text-muted">명장면을 받아 오는 중…</p>;
    case "gone":
      return <p className="font-hand text-xl text-muted lg:text-2xl">남은 장면이 없어요</p>;
    case "clean":
      return (
        <>
          <p className="font-hand text-2xl font-bold lg:text-3xl">오타 없이 깔끔했어요</p>
          <p className="text-sm text-muted">손끝이 단단했네요.</p>
        </>
      );
    case "slip":
      return card.slip ? <SlipScene label={card.label ?? ""} slip={card.slip} /> : null;
  }
}

function SlipScene({ label, slip }: { label: string; slip: NonNullable<SlipCard["slip"]> }) {
  const hanyeong = slip.kind === "hanyeong";
  const result = hanyeong && slip.converted ? slip.converted : slip.expected;
  return (
    <>
      <p className="font-hand text-xl font-bold lg:text-2xl">{label}</p>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 break-all">
        <span className="sr-only">친 글자</span>
        <span
          className={`text-2xl text-muted line-through decoration-danger decoration-[1.5px] lg:text-3xl ${hanyeong ? "font-mono" : "font-sans"}`}
        >
          {slip.typed}
        </span>
        <span aria-hidden className="font-hand text-2xl text-muted lg:text-3xl">
          →
        </span>
        <span className="sr-only">{hanyeong ? "한글로 바꾸면" : "치려던 글자"}</span>
        <span className="text-2xl font-semibold lg:text-3xl">{result}</span>
      </p>
      {hanyeong && slip.converted !== slip.expected && <p className="text-sm text-muted">치려던 말: {slip.expected}</p>}
      <p className="mt-auto text-sm text-muted">{NOTE[slip.kind]}</p>
    </>
  );
}
