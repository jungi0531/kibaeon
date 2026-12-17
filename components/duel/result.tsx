"use client";

/** 시리즈 최종 결과: 점수, 두 캐릭터(이김·짐), 판별 기록, 바로 재대결 */
import { KeycapCharacter } from "@/components/character/keycap-character";
import { CrownIcon } from "@/components/paper/icons";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { characterById } from "@/lib/characters";
import { seriesOutcome } from "@/lib/duel/machine";
import { rematchControl, scoreCaption, scoreSides, seriesHeadline } from "@/lib/duel/view";
import { formatSeconds } from "@/lib/practice";
import { PlayerName } from "./player-name";
import { SlipReveal } from "./slip-reveal";
import { ScoreBoard } from "./score-board";
import type { useDuelRoom } from "./use-duel-room";

type Room = ReturnType<typeof useDuelRoom>;

export function DuelResult({ room }: { room: Room }) {
  const { state, send, toLobby } = room;
  const me = state.meId;
  const result = seriesOutcome(state);
  const rematch = rematchControl(state);
  const sides = scoreSides(state);

  const onRematch = () => {
    if (rematch.action === "lobby") toLobby();
    else send({ type: "rematch", playerId: me, round: state.round });
  };

  return (
    <section aria-live="polite" className="flex flex-col gap-5 lg:gap-8">
      <h2 className={`${titleClass} text-4xl lg:text-6xl`}>{seriesHeadline(state)}</h2>

      <ul className="grid grid-cols-2 gap-3 lg:gap-6">
        {sides.map((side) => {
          const winner = result.kind === "win" && result.winnerId === side.playerId;
          return (
            <SketchPanel
              as="li"
              key={side.playerId}
              tone={winner ? "ink" : "soft"}
              className="flex flex-col items-center gap-2 p-3 lg:gap-4 lg:p-8"
            >
              <div className="w-full max-w-[min(150px,22dvh)] lg:max-w-[240px]">
                <KeycapCharacter
                  state={result.kind === "win" ? (winner ? "win" : "lose") : "idle"}
                  character={side.character}
                  name={characterById(side.character).label}
                />
              </div>
              <span className="flex max-w-full items-center gap-1 text-base font-semibold lg:text-2xl">
                {winner && <CrownIcon className="h-4 w-4 shrink-0 lg:h-5 lg:w-5" />}
                <PlayerName name={side.name} isMe={side.isMe} />
              </span>
              <span className="text-sm text-muted">
                {winner ? "승리" : side.playerId === state.forfeitBy ? "나감" : `${side.wins}판 이김`}
              </span>
            </SketchPanel>
          );
        })}
      </ul>

      <SketchPanel as="div" tone="soft" className="flex flex-col gap-3 p-3 lg:gap-4 lg:p-6">
        <ScoreBoard sides={sides} caption={scoreCaption(state)} />
        {state.rounds.length > 0 && (
          <table className="w-full text-sm tabular-nums lg:text-base">
            <caption className="sr-only">판별 기록</caption>
            <thead className="text-xs text-muted lg:text-sm">
              <tr>
                <th scope="col" className="py-1 text-left font-normal">
                  판
                </th>
                {sides.map((side) => (
                  <th key={side.playerId} scope="col" className="max-w-0 py-1 text-right font-normal">
                    <PlayerName name={side.name} isMe={side.isMe} className="justify-end" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.rounds.map((round, i) => (
                <tr key={round.round} className="border-t border-border">
                  <th scope="row" className="py-1.5 text-left font-medium">
                    {i + 1}라운드
                    {round.winnerId === null && <span className="ml-1 text-xs font-normal text-muted">비김</span>}
                  </th>
                  {sides.map((side) => {
                    const r = round.results[side.playerId];
                    const won = round.winnerId === side.playerId;
                    return (
                      <td key={side.playerId} className={`py-1.5 text-right ${won ? "font-bold" : "text-muted"}`}>
                        {r ? formatSeconds(r.timeMs) : "—"}
                        {won && " 승"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SketchPanel>

      {/*
        오타 명장면(두 사람의 슬립 나란히). TODO(phase 5): 결과 카드(공유하기·이미지 저장·링크 복사)도 여기.
        점수·캐릭터 패널과 재대결 버튼 사이에 둔다.
      */}
      <SeriesExtrasSlot state={state} />

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-4">
          <Keycap variant="primary" size="lg" disabled={rematch.disabled} onClick={onRematch}>
            {rematch.label}
          </Keycap>
          <KeycapLink href="/" size="lg">
            로비로
          </KeycapLink>
        </div>
        <p role="status" className={`min-h-5 text-sm ${rematch.status === "opponentLeft" || rematch.status === "timedOut" ? "text-danger" : "text-muted"}`}>
          {rematch.hint}
        </p>
      </div>
    </section>
  );
}

/** 시리즈 결과 아래 덧붙는 것: 오타 명장면(phase 5 에서 결과 카드가 더해진다) */
function SeriesExtrasSlot({ state }: { state: Room["state"] }) {
  return <SlipReveal state={state} />;
}
