/**
 * 튜브 대전 작은 조각: 입력과 일치한 글자를 강조한 단어, 튜브 칸 게이지, 손그림 물결.
 * 색은 테마 토큰만, 물결·튜브는 코드(SVG)로 그린다.
 */
import type { CSSProperties } from "react";
import { WIN_TUBES } from "@/lib/tube/engine";
import type { WordMatch } from "@/lib/tube/match";
import { wavePath } from "@/lib/tube/wave";

/** 단어: 맞은 글자는 진하게 칠하고, 조합 중인 다음 글자는 점선 밑줄("입력 중") */
export function MatchedWord({ word, match, className = "" }: { word: string; match: WordMatch | null; className?: string }) {
  const chars = Array.from(word);
  return (
    <span className={`inline-flex font-sans font-bold tracking-wide ${className}`}>
      {chars.map((ch, i) => {
        const done = match !== null && i < match.chars;
        const typing = match !== null && match.partial && i === match.chars;
        return (
          <span
            key={i}
            data-matched={done ? "" : undefined}
            className={
              done
                ? "rounded-sm bg-accent text-fg"
                : typing
                  ? "underline decoration-dashed decoration-2 underline-offset-4"
                  : ""
            }
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}

/** 단어 카드 테두리: 입력과 일치하면 굵은 잉크 선, 아니면 옅은 선 */
export const wordCardClass = (matched: boolean) =>
  `rounded-lg border-2 px-2 py-1 transition-colors ${matched ? "border-fg bg-surface shadow-[0_2px_0_var(--color-fg)]" : "border-border bg-surface"}`;

/** 튜브 칸 게이지(8칸). 4칸 이하·2칸 이하는 위험 색 */
export function TubeGauge({ tubes, className = "" }: { tubes: number; className?: string }) {
  return (
    <span aria-hidden className={`inline-flex gap-[2px] ${className}`}>
      {Array.from({ length: WIN_TUBES }, (_, i) => (
        <span
          key={i}
          className={`h-2 w-1.5 rounded-[2px] border lg:h-2.5 lg:w-2 ${
            i < tubes ? (tubes <= 2 ? "border-danger bg-danger" : "border-fg bg-accent") : "border-border bg-transparent"
          }`}
        />
      ))}
    </span>
  );
}

/** 튜브 칸 숫자(헤드리스 확인용 data-player) */
export function TubeCount({
  playerId,
  tubes,
  className = "",
  testId = true,
}: {
  playerId: string;
  tubes: number;
  className?: string;
  /** 같은 사람의 숫자가 화면에 두 번 있으면 한쪽만 식별자를 단다 */
  testId?: boolean;
}) {
  return (
    <>
      <span
        aria-hidden
        data-testid={testId ? "tube-count" : undefined}
        data-player={testId ? playerId : undefined}
        data-tubes={tubes} className={`font-sans font-bold tabular-nums ${className}`}>
        {tubes}
      </span>
      <span className="sr-only">튜브 {tubes}칸</span>
    </>
  );
}

/** 손그림 물결 한 줄(연필로 두 번 그은 듯 살짝 어긋난 선) */
export function WaveLine({ className = "", seed = 0, style }: { className?: string; seed?: number; style?: CSSProperties }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 400 24" preserveAspectRatio="none" className={`overflow-visible ${className}`} style={style}>
      <path d={wavePath(seed)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path
        d={wavePath(seed + 1)}
        transform="translate(3 2)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.35"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
