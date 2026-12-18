"use client";

import { useEffect, useRef, useState } from "react";
import type { CharacterId } from "@/lib/characters";
import type { DuelState } from "@/lib/duel/machine";
import { LOBBY_REFRESH_MS, advertisedEntry, lobbyPresenceOf } from "@/lib/lobby/listing";
import { isLobbyPublic } from "@/lib/lobby/public-store";
import { getRealtimeAdapter, type LobbyChannel } from "@/lib/realtime";

/**
 * 방을 만든 사람이 "로비에 공개"로 만든 방이면, 방에 있는 동안 로비 채널에 방을 알린다.
 * 게임 로직은 건드리지 않고 상태에서 인원·단계만 읽는다(lobbyPresenceOf).
 */
export function useLobbyAdvert({
  code,
  hostNickname,
  character,
  state,
  enabled = true,
}: {
  code: string;
  hostNickname: string;
  character: CharacterId;
  state: DuelState;
  /** false 면 알리지 않고 내린다(없는 방 등) */
  enabled?: boolean;
}) {
  const [open] = useState(() => isLobbyPublic(code));
  const lobbyRef = useRef<LobbyChannel | null>(null);
  const { joined, players, phase } = lobbyPresenceOf(state);

  useEffect(() => {
    if (!open) return;
    const lobby = getRealtimeAdapter().lobby();
    lobbyRef.current = lobby;
    return () => {
      lobbyRef.current = null;
      lobby.advertise(null);
      void lobby.leave();
    };
  }, [open]);

  // 값이 바뀌면 바로, 그 사이에는 주기적으로 다시 알린다(오래된 항목으로 지워지지 않게)
  useEffect(() => {
    const lobby = lobbyRef.current;
    if (!open || !lobby) return;
    if (!enabled) {
      lobby.advertise(null);
      return;
    }
    const send = () => lobby.advertise(advertisedEntry({ code, hostNickname, character, joined, players, phase, now: Date.now() }));
    send();
    const timer = window.setInterval(send, LOBBY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [open, enabled, code, hostNickname, character, joined, players, phase]);
}
