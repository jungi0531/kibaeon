"use client";

import { useEffect, useState } from "react";
import type { LobbyEntry } from "@/lib/lobby/listing";
import { getRealtimeAdapter } from "@/lib/realtime";

/** 로비 방 목록 구독. null = 아직 연결 중 */
export function useLobbyEntries(): LobbyEntry[] | null {
  const [entries, setEntries] = useState<LobbyEntry[] | null>(null);
  useEffect(() => {
    const lobby = getRealtimeAdapter().lobby();
    const off = lobby.onEntries(setEntries);
    return () => {
      off();
      void lobby.leave();
    };
  }, []);
  return entries;
}
