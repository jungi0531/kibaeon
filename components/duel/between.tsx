"use client";

/** 판 사이(약 2.5초): 방금 판의 승자·패자 캐릭터, 두 사람 기록, 점수. 다음 판 start 는 호스트가 보낸다 */
import { KeycapCharacter } from "@/components/character/keycap-character";
import { CrownIcon } from "@/components/paper/icons";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { characterById } from "@/lib/characters";
import type { CharacterState } from "@/lib/character/pose";
import { lastRound, playClock, roundBanner, scoreSides, type ScoreSide } from "@/lib/duel/view";
import { formatSeconds } from "@/lib/practice";
import { useDisplayClock } from "@/components/use-display-clock";
import { ScoreBoard } from "./score-board";
import type { useDuelRoom } from "./use-duel-room";

type Room = ReturnType<typeof useDuelRoom>;

export function DuelBetween({ room }: { room: Room }) {
  const { state } = room;
  const banner = roundBanner(state);
  const round = lastRound(state);
  const sides = scoreSides(state);
  // 상대가 끊겼을 때만 남은 초를 보여 주므로 그때만 시계를 돌린다
  const gone = state.opponentGoneSince !== null;
  const now = useDisplayClock(gone, (t) => `${playClock(state, t, null).goneLeft}`);
  const goneLeft = gone ? playClock(state, now, null).goneLeft : null;
  if (!banner || !round) return null;

  const pose = (side: ScoreSide): CharacterState =>
    banner.winnerId === null ? "idle" : side.playerId === banner.winnerId ? "win" : "lose";

  return (
    <section aria-live="polite" className="flex flex-col gap-4 lg:gap-8">
      <div className="flex flex-col gap-1">
        <h2 className={`${titleClass} text-3xl lg:text-5xl`}>{banner.headline}</h2>
        <p className="text-sm text-muted lg:text-base">{banner.next}</p>
      </div>

      <ul className="grid grid-cols-2 gap-3 lg:gap-6">
        {sides.map((side) => {
          const result = round.results[side.playerId];
          const winner = side.playerId === banner.winnerId;
          return (
            <SketchPanel
              as="li"
              key={side.playerId}
              tone={winner ? "ink" : "soft"}
              className="flex flex-col items-center gap-2 p-3 lg:gap-3 lg:p-6"
            >
              <div className="w-full max-w-[min(140px,20dvh)] lg:max-w-[220px]">
                <KeycapCharacter state={pose(side)} character={side.character} name={characterById(side.character).label} />
              </div>
              <span className="flex max-w-full items-center gap-1 text-sm font-semibold lg:text-lg">
                {winner && <CrownIcon className="h-4 w-4 shrink-0" />}
                <span className="truncate">{side.name}</span>
                {side.isMe && <span className="shrink-0 text-xs font-normal text-muted">(나)</span>}
              </span>
              <span className="text-sm text-muted tabular-nums lg:text-base">
                {result ? `${formatSeconds(result.timeMs)} · ${result.wpm}타/분` : "완주하지 못했어요"}
              </span>
            </SketchPanel>
          );
        })}
      </ul>

      <SketchPanel as="div" tone="soft" className="p-3 lg:p-6">
        <ScoreBoard sides={sides} />
      </SketchPanel>

      {goneLeft !== null && (
        <p role="status" className="text-sm text-danger">
          상대 연결이 끊겼어요. {goneLeft}초 기다리는 중…
        </p>
      )}
    </section>
  );
}
