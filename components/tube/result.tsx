"use client";

import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { characterById } from "@/lib/characters";
import type { TubeGame } from "@/lib/tube/engine";
import { rematchHint, resultHeadline, resultRows } from "@/lib/tube/view";
import type { TubeRoom } from "./use-tube-room";

/** 결과: 순위표(순위·캐릭터·이름·튜브/생존·한 줄 타이틀) + 바로 다시 하기 + 로비로 */
export function TubeResult({ room, game }: { room: TubeRoom; game: TubeGame }) {
  const { state } = room;
  const rows = resultRows(game, state.meId);
  const hint = rematchHint({ isHost: room.isHost, canStart: room.canStart, asked: room.rematchAsked === game.game });

  return (
    <SketchPanel data-testid="tube-result" className="flex flex-col gap-4 p-4 lg:mx-auto lg:w-full lg:max-w-3xl lg:gap-6 lg:p-10">
      <h2 className={`${titleClass} text-center text-3xl lg:text-5xl`}>{resultHeadline(game, state.meId)}</h2>

      <ol className="flex flex-col gap-2">
        {rows.map((row) => (
          <SketchPanel
            as="li"
            tone="soft"
            key={row.playerId}
            data-testid="tube-rank"
            data-player={row.playerId}
            data-rank={row.rank}
            className={`grid grid-cols-[1.75rem_2.5rem_minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 lg:grid-cols-[2.5rem_3.5rem_minmax(0,1fr)_auto] lg:gap-4 lg:px-4 ${row.isMe ? "border-fg" : ""}`}
          >
            <span className="font-hand text-2xl lg:text-3xl">{row.rank}</span>
            <div className="w-10 lg:w-14">
              <KeycapCharacter
                state={row.playerId === game.winnerId ? "win" : row.alive ? "idle" : "lose"}
                character={row.character}
                name={characterById(row.character).label}
              />
            </div>
            <span className="flex min-w-0 flex-col">
              <PlayerName name={row.name} isMe={row.isMe} className="font-semibold lg:text-lg" />
              {row.title && <span className="text-xs text-muted lg:text-sm">{row.title}</span>}
            </span>
            <span className="text-right font-sans text-plain-sm font-semibold tabular-nums lg:text-plain-base">
              {row.alive ? `튜브 ${row.tubes}칸` : row.left ? "나갔어요" : "풍덩"}
            </span>
          </SketchPanel>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <Keycap
          variant="primary"
          size="lg"
          data-testid="tube-rematch"
          disabled={room.isHost ? !room.canStart : room.rematchAsked === game.game}
          onClick={room.rematch}
        >
          바로 다시 하기
        </Keycap>
        <KeycapLink href="/" size="lg">
          로비로 가기
        </KeycapLink>
      </div>
      <p role="status" className="min-h-5 text-center text-sm text-muted">
        {hint}
      </p>
    </SketchPanel>
  );
}
