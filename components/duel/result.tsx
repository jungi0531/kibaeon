"use client";

import { CrownIcon } from "@/components/paper/icons";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { outcome } from "@/lib/duel/machine";
import { meFirst, rematchControl, resultHeadline, roomNicknames } from "@/lib/duel/view";
import { formatSeconds } from "@/lib/practice";
import type { useDuelRoom } from "./use-duel-room";

type Room = ReturnType<typeof useDuelRoom>;

export function DuelResult({ room }: { room: Room }) {
  const { state, send } = room;
  const me = state.meId;
  const result = outcome(state);
  const rematch = rematchControl(state);
  const title = resultHeadline(result, me);
  const rows = meFirst(state.roster, me);
  const names = roomNicknames(state);

  return (
    <section aria-live="polite" className="flex flex-col gap-6 lg:gap-10">
      <h2 className={`${titleClass} text-4xl lg:text-6xl`}>{title}</h2>

      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-6">
        {rows.map((p) => {
          const r = state.results[p.playerId];
          const winner = result.kind === "win" && result.winnerId === p.playerId;
          return (
            <SketchPanel
              as="li"
              key={p.playerId}
              tone={winner ? "ink" : "soft"}
              className="flex flex-col gap-3 p-4 lg:p-8"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-lg font-semibold lg:text-2xl">
                  {names.get(p.playerId) ?? p.nickname}
                  {p.playerId === me && <span className="ml-1 text-sm font-normal text-muted">(나)</span>}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium">
                  {winner && <CrownIcon className="h-4 w-4" />}
                  {winner ? "승리" : result.kind === "draw" ? "무승부" : p.playerId === state.forfeitBy ? "나감" : ""}
                </span>
              </div>
              {r ? (
                <dl className="grid grid-cols-3 gap-2">
                  <Item label="타수" value={`${r.wpm}`} unit="타/분" />
                  <Item label="정확도" value={`${r.accuracy}`} unit="%" />
                  <Item label="시간" value={formatSeconds(r.timeMs)} />
                </dl>
              ) : (
                <p className="text-muted">완주하지 못했어요</p>
              )}
            </SketchPanel>
          );
        })}
      </ul>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-4">
          <Keycap
            variant="primary"
            size="lg"
            disabled={rematch.disabled}
            onClick={() => send({ type: "rematch", playerId: me, round: state.round })}
          >
            {rematch.label}
          </Keycap>
          <KeycapLink href="/" size="lg">
            로비로
          </KeycapLink>
        </div>
        <p role="status" className="min-h-5 text-sm text-muted">
          {rematch.hint}
        </p>
      </div>
    </section>
  );
}

function Item({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className="text-xl font-bold whitespace-nowrap tabular-nums lg:text-3xl">
        {value}
        {unit && <span className="ml-0.5 text-xs font-normal text-muted lg:text-base">{unit}</span>}
      </dd>
    </div>
  );
}
