"use client";

import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import type { BatteryGame } from "@/lib/battery/engine";
import { rematchHint, resultHeadline, resultRows, type ResultRow } from "@/lib/battery/view";
import { characterById } from "@/lib/characters";
import { BatteryMark, SleepyCharacter } from "./parts";
import type { BatteryRoom } from "./use-battery-room";

const statusText = (row: ResultRow): string => (row.status === "left" ? "나갔어요" : row.status === "drained" ? "방전" : `배터리 ${row.battery}칸`);

/** 결과: 경량 순위표(순위·캐릭터·이름·타이틀·배터리/방전/나갔어요) + 바로 다시 하기 + 로비로 가기 */
export function BatteryResult({ room, game }: { room: BatteryRoom; game: BatteryGame }) {
  const { state } = room;
  const rows = resultRows(game, state.meId);
  const asked = room.rematchAsked === game.game;
  const hint = rematchHint({ isHost: room.isHost, canStart: room.canStart, asked });

  return (
    <SketchPanel data-testid="battery-result" className="flex flex-col gap-4 p-4 lg:mx-auto lg:w-full lg:max-w-3xl lg:gap-6 lg:p-10">
      <h2 className={`${titleClass} text-center text-3xl lg:text-5xl`}>{resultHeadline(game, state.meId)}</h2>

      <ol className="flex flex-col gap-2">
        {rows.map((row) => (
          <SketchPanel
            as="li"
            tone="soft"
            key={row.playerId}
            data-testid="battery-rank"
            data-player={row.playerId}
            data-rank={row.rank}
            className={`grid grid-cols-[1.75rem_2.5rem_minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 lg:grid-cols-[2.5rem_3.5rem_minmax(0,1fr)_auto] lg:gap-4 lg:px-4 ${row.isMe ? "border-fg" : ""}`}
          >
            <span className="font-hand text-2xl lg:text-3xl">{row.rank}</span>
            <div className={`w-10 lg:w-14 ${row.status === "battery" ? "" : "opacity-70 grayscale"}`}>
              {row.status === "battery" ? (
                <KeycapCharacter state={row.winner ? "win" : "idle"} character={row.character} name={characterById(row.character).label} />
              ) : (
                <SleepyCharacter character={row.character} />
              )}
            </div>
            <span className="flex min-w-0 flex-col">
              <PlayerName name={row.name} isMe={row.isMe} className="font-semibold lg:text-lg" />
              <span className="text-xs text-muted lg:text-sm">{row.title}</span>
            </span>
            <span className="flex items-center gap-1.5 text-right font-sans text-plain-sm font-semibold tabular-nums lg:text-plain-base">
              {row.status === "battery" && <BatteryMark battery={row.battery} className="h-3.5 w-6" />}
              {statusText(row)}
            </span>
          </SketchPanel>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <Keycap variant="primary" size="lg" data-testid="battery-rematch" disabled={room.isHost ? !room.canStart : asked} onClick={room.rematch}>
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
