"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { outcome } from "@/lib/duel/machine";
import { meFirst, rematchControl, resultHeadline } from "@/lib/duel/view";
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

  return (
    <section aria-live="polite" className="flex flex-col gap-6 lg:gap-10">
      <h2 className="text-2xl font-bold lg:text-4xl">{title}</h2>

      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-6">
        {rows.map((p) => {
          const r = state.results[p.playerId];
          const winner = result.kind === "win" && result.winnerId === p.playerId;
          return (
            <li
              key={p.playerId}
              className={`flex flex-col gap-3 rounded-xl border p-4 lg:p-8 ${winner ? "border-fg" : "border-border"} bg-surface`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-lg font-semibold lg:text-2xl">
                  {p.nickname}
                  {p.playerId === me && <span className="ml-1 text-sm font-normal text-muted">(나)</span>}
                </span>
                <span className="shrink-0 text-sm font-medium">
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
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-4">
          <button
            type="button"
            disabled={rematch.disabled}
            onClick={() => send({ type: "rematch", playerId: me, round: state.round })}
            className={buttonClass("primary")}
          >
            {rematch.label}
          </button>
          <Link href="/" className={buttonClass()}>
            홈으로
          </Link>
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
