"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { inviteUrl, lobbyHint, lobbySeats } from "@/lib/duel/view";
import type { useDuelRoom } from "./use-duel-room";

type Room = ReturnType<typeof useDuelRoom>;

/** onEditNickname 이 null 이면(로그인) 닉네임은 내 기록 페이지에서 바꾼다 */
export function DuelLobby({ code, room, onEditNickname }: { code: string; room: Room; onEditNickname: (() => void) | null }) {
  const { state, setReady } = room;
  const seats = lobbySeats(state);
  const count = seats.filter(Boolean).length;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.2fr] lg:gap-8">
      <InviteCard code={code} />

      <section className="flex flex-col gap-4 rounded-xl border border-border p-5 lg:p-8">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold lg:text-2xl">참가자 {count}/2</h2>
          {onEditNickname ? (
            <button type="button" onClick={onEditNickname} className="text-sm text-muted underline underline-offset-4 hover:text-fg">
              닉네임 바꾸기
            </button>
          ) : (
            <Link href="/me" className="text-sm text-muted underline underline-offset-4 hover:text-fg">
              닉네임 바꾸기
            </Link>
          )}
        </div>

        <ul className="flex flex-col gap-2">
          {seats.map((seat, slot) =>
            seat ? (
              <li key={seat.playerId} className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-4 lg:py-5">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-semibold lg:text-lg">{seat.nickname}</span>
                  {seat.isMe && <span className="text-sm text-muted">(나)</span>}
                  {seat.isHost && <span className="rounded border border-border px-1.5 py-0.5 text-xs text-muted">방장</span>}
                </span>
                <span className={`shrink-0 text-sm font-medium ${seat.ready ? "text-fg" : "text-muted"}`}>
                  {seat.ready ? "준비 완료" : "준비 전"}
                </span>
              </li>
            ) : (
              <li key={`empty-${slot}`} className="rounded-lg border border-dashed border-border px-4 py-4 text-muted lg:py-5">
                친구를 기다리는 중…
              </li>
            ),
          )}
        </ul>

        <button
          type="button"
          onClick={() => setReady(!state.myReady)}
          className={buttonClass(state.myReady ? "secondary" : "primary", "w-full")}
        >
          {state.myReady ? "준비 취소" : "준비"}
        </button>
        <p role="status" className="text-center text-sm text-muted">
          {lobbyHint(state)}
        </p>
      </section>
    </div>
  );
}

function InviteCard({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  const url = inviteUrl(typeof window === "undefined" ? "" : window.location.origin, code);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const share = async () => {
    if (canShare) {
      try {
        await navigator.share({ title: "키배온 타자 대결", text: "나랑 한글 타자 대결하자!", url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage("링크를 복사했어요. 친구에게 보내 주세요.");
    } catch {
      setMessage("복사하지 못했어요. 아래 링크를 직접 복사해 주세요.");
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 lg:p-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold lg:text-2xl">친구 초대</h2>
        <p className="text-sm text-muted">링크를 받은 친구는 닉네임만 정하고 들어와요.</p>
      </div>
      <p className="font-mono text-3xl font-bold tracking-[0.3em] lg:text-5xl" aria-label={`방 코드 ${code.split("").join(" ")}`}>
        {code}
      </p>
      <p className="truncate rounded-lg border border-border bg-bg px-3 py-2 font-mono text-sm text-muted select-all">{url}</p>
      <button type="button" onClick={share} className={buttonClass("primary")}>
        {canShare ? "초대 링크 공유" : "초대 링크 복사"}
      </button>
      <p role="status" className="min-h-5 text-sm text-muted">
        {message}
      </p>
    </section>
  );
}
