"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CrownIcon } from "@/components/paper/icons";
import { Keycap } from "@/components/paper/keycap";
import { DrawnKeycap } from "@/components/paper/drawn-keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { characterById, type CharacterId } from "@/lib/characters";
import { inviteUrl, lobbyHint, lobbySeats } from "@/lib/duel/view";
import type { useDuelRoom } from "./use-duel-room";

type Room = ReturnType<typeof useDuelRoom>;

/** onEditNickname 이 null 이면(로그인) 닉네임은 내 기록 페이지에서 바꾼다 */
export function DuelLobby({
  code,
  room,
  character,
  onEditNickname,
}: {
  code: string;
  room: Room;
  character: CharacterId;
  onEditNickname: (() => void) | null;
}) {
  const { state, setReady } = room;
  const seats = lobbySeats(state);
  const count = seats.filter(Boolean).length;
  const mine = characterById(character);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr] lg:gap-8">
      <InviteCard code={code} />

      <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={`${titleClass} text-3xl lg:text-4xl`}>참가자 {count}/2</h2>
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

        <ul className="flex flex-col gap-3">
          {seats.map((seat, slot) =>
            seat ? (
              <SketchPanel as="li" tone="soft" key={seat.playerId} className="flex items-center justify-between gap-3 px-3 py-3 lg:px-4 lg:py-4">
                <span className="flex min-w-0 items-center gap-3">
                  {seat.isMe ? (
                    <Image src={mine.src} alt="" width={48} height={48} sizes="48px" className="h-11 w-11 shrink-0 object-contain lg:h-12 lg:w-12" />
                  ) : (
                    <DrawnKeycap label={Array.from(seat.nickname)[0] ?? "?"} className="mx-1 h-9 w-9 shrink-0 text-xl" />
                  )}
                  <span className="truncate font-semibold lg:text-lg">{seat.nickname}</span>
                  {seat.isMe && <span className="shrink-0 text-sm text-muted">(나)</span>}
                  {seat.isHost && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 text-xs text-muted">
                      <CrownIcon className="h-3.5 w-3.5" />
                      방장
                    </span>
                  )}
                </span>
                <span
                  className={`shrink-0 rounded-md border-2 px-2 py-0.5 text-sm font-medium ${seat.ready ? "border-fg bg-accent text-fg" : "border-border text-muted"}`}
                >
                  {seat.ready ? "준비 완료" : "준비 전"}
                </span>
              </SketchPanel>
            ) : (
              <SketchPanel as="li" tone="dashed" double={false} key={`empty-${slot}`} className="flex items-center gap-3 px-3 py-4 text-muted lg:py-5">
                <DrawnKeycap label="?" tone="ghost" className="mx-1 h-9 w-9 text-xl" />
                친구를 기다리는 중…
              </SketchPanel>
            ),
          )}
        </ul>

        <Keycap
          variant={state.myReady ? "default" : "primary"}
          size="lg"
          data-pressed={state.myReady}
          onClick={() => setReady(!state.myReady)}
          className="w-full"
        >
          {state.myReady ? "준비 취소" : "준비"}
        </Keycap>
        <p role="status" className="text-center text-sm text-muted">
          {lobbyHint(state)}
        </p>
      </SketchPanel>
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
    <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
      <div className="flex flex-col gap-1">
        <h2 className={`${titleClass} text-3xl lg:text-4xl`}>친구 초대</h2>
        <p className="text-sm text-muted">링크를 받은 친구는 닉네임만 정하고 들어와요.</p>
      </div>
      <p className="flex gap-1.5 lg:gap-2" aria-label={`방 코드 ${code.split("").join(" ")}`}>
        {code.split("").map((ch, i) => (
          <DrawnKeycap key={i} label={ch} mono className="h-11 w-10 text-2xl lg:h-14 lg:w-12 lg:text-3xl" />
        ))}
      </p>
      <p className="truncate rounded-lg border-2 border-dashed border-border bg-bg px-3 py-2 font-mono text-sm text-muted select-all">{url}</p>
      <Keycap variant="primary" size="lg" onClick={share} className="w-full">
        {canShare ? "초대 링크 공유" : "초대 링크 복사"}
      </Keycap>
      <p role="status" className="min-h-5 text-sm text-muted">
        {message}
      </p>
    </SketchPanel>
  );
}
