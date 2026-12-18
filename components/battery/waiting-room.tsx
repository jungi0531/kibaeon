"use client";

import Image from "next/image";
import { useState } from "react";
import { PlayerName } from "@/components/duel/player-name";
import { CrownIcon, LinkIcon } from "@/components/paper/icons";
import { DrawnKeycap } from "@/components/paper/drawn-keycap";
import { Keycap } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { DEFAULT_CHARACTER, characterById } from "@/lib/characters";
import { disambiguateNicknames } from "@/lib/duel/nicknames";
import { FULL_BATTERY, MAX_PLAYERS } from "@/lib/battery/engine";
import { batteryWordPackLabels, type BatteryWordPackId } from "@/lib/battery/words";
import { hostOfRoom, seatedMembers } from "@/lib/battery/room";
import { batteryInviteUrl, waitingHint } from "@/lib/battery/view";
import type { BatteryRoom } from "./use-battery-room";

/** 대기실: 초대 링크 복사 + 참가자 2~4명 + 방장의 시작 버튼 */
export function BatteryWaiting({ code, room }: { code: string; room: BatteryRoom }) {
  const { state, canStart, isHost } = room;
  const seats = seatedMembers(state);
  const names = disambiguateNicknames(seats);
  const hostId = hostOfRoom(state);
  const empty = MAX_PLAYERS - seats.length;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr] lg:gap-8">
      <InviteCard code={code} wordPacks={room.wordPacks} />

      <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={`${titleClass} text-3xl lg:text-4xl`}>
            참가자 {seats.length}/{MAX_PLAYERS}
          </h2>
          <span
            data-testid="battery-word-packs"
            className="inline-flex items-center rounded-full border-2 border-border bg-bg px-2.5 py-0.5 text-xs font-semibold text-fg lg:text-sm"
          >
            {batteryWordPackLabels(room.wordPacks).join(" · ")}
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-2 lg:gap-3">
          {seats.map((m) => (
            <SketchPanel
              as="li"
              tone="soft"
              key={m.playerId}
              data-testid="battery-seat"
              data-player={m.playerId}
              className="flex min-w-0 items-center gap-2 px-2 py-2 lg:gap-3 lg:px-3 lg:py-3"
            >
              <Image
                src={characterById(m.character ?? DEFAULT_CHARACTER).src}
                alt=""
                width={40}
                height={40}
                sizes="40px"
                className="h-9 w-9 shrink-0 object-contain lg:h-10 lg:w-10"
              />
              <span className="flex min-w-0 flex-col">
                <PlayerName name={names.get(m.playerId) ?? m.nickname} isMe={m.playerId === state.meId} className="text-sm font-semibold lg:text-base" />
                {m.playerId === hostId && (
                  <span className="inline-flex items-center gap-0.5 text-xs text-muted">
                    <CrownIcon className="h-3.5 w-3.5" />
                    방장
                  </span>
                )}
              </span>
            </SketchPanel>
          ))}
          {Array.from({ length: empty }, (_, i) => (
            <SketchPanel as="li" tone="dashed" double={false} key={`empty-${i}`} className="flex items-center gap-2 px-2 py-2 text-sm text-muted lg:py-3">
              <DrawnKeycap label="?" tone="ghost" className="h-8 w-8 shrink-0 text-lg" />
              빈 자리
            </SketchPanel>
          ))}
        </ul>

        {isHost ? (
          <Keycap variant="primary" size="lg" data-testid="battery-start" disabled={!canStart} onClick={room.start} className="w-full">
            배터리 쟁탈전 시작
          </Keycap>
        ) : null}
        <p role="status" className="text-center text-sm text-muted">
          {waitingHint({ seated: seats.length, isHost })}
        </p>
        <p className="text-xs text-muted">
          바닥에 떨어진 배터리 단어를 먼저 치면 내 배터리가 차요(급속은 +2). 상대 카드의 단어를 치면 그 사람 배터리가 한 칸 빠져요. {FULL_BATTERY}칸이면 완충 승리, 0칸이면 방전!
        </p>
      </SketchPanel>
    </div>
  );
}

function InviteCard({ code, wordPacks }: { code: string; wordPacks: readonly BatteryWordPackId[] }) {
  const [message, setMessage] = useState("");
  const url = batteryInviteUrl(typeof window === "undefined" ? "" : window.location.origin, code, wordPacks);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("링크를 복사했어요! 친구에게 보내 주세요.");
    } catch {
      setMessage("복사하지 못했어요. 아래 링크를 직접 복사해 주세요.");
    }
  };
  const copied = message.startsWith("링크를 복사했어요");

  return (
    <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
      <div className="flex flex-col gap-1">
        <h2 className={`${titleClass} text-3xl lg:text-4xl`}>친구 초대</h2>
        <p className="text-sm text-muted">최대 네 명까지 함께해요. 링크를 받은 친구는 닉네임만 정하고 들어와요.</p>
      </div>
      <p className="flex gap-1.5 lg:gap-2" aria-label={`방 코드 ${code.split("").join(" ")}`}>
        {code.split("").map((ch, i) => (
          <DrawnKeycap key={i} label={ch} mono className="h-11 w-10 text-2xl lg:h-14 lg:w-12 lg:text-3xl" />
        ))}
      </p>
      <p className="truncate rounded-lg border-2 border-dashed border-border bg-bg px-3 py-2 font-mono text-plain-sm font-normal text-muted select-all">{url}</p>
      <Keycap variant="primary" size="lg" data-testid="battery-invite-copy" onClick={copy} className="w-full gap-2">
        <LinkIcon className="h-5 w-5" />
        {copied ? "복사했어요!" : "초대 링크 복사"}
      </Keycap>
      <p role="status" data-testid="battery-invite-status" className="min-h-5 text-sm text-muted">
        {message}
      </p>
    </SketchPanel>
  );
}
