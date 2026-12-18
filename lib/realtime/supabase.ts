/**
 * Supabase Realtime 어댑터: 채널 `room:{code}` 의 presence(접속자) + broadcast(경기 이벤트).
 * 채널 동작(입장 판정·재연결·pagehide)은 presence-channel.ts 가 대결·배터리·퀴즈 공통으로 맡는다.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { BROADCAST_EVENT, channelName, parseDuelEvent } from "@/lib/duel/protocol";
import { createSupabasePresenceChannel } from "./presence-channel";
import { createSupabaseLobby } from "./supabase-lobby";
import type { RealtimeAdapter } from "./types";

export { presenceMembers } from "./presence-channel";

export interface SupabaseAdapterOptions {
  now?: () => number;
  /** 첫 presence 상태가 오지 않을 때 기다리는 최대 시간 */
  settleMs?: number;
  /** (allowCreate=false) 다른 접속자를 기다리는 시간. 지나면 없는 방 */
  notFoundMs?: number;
  /** 로비 presence key 생성(기본: 무작위) */
  lobbyKey?: () => string;
  /** 로비 채널을 마지막 사용처가 떠난 뒤 지우기까지 기다리는 시간 */
  lobbyIdleMs?: number;
  /** 로비 목록에서 오래된 방을 다시 거르는 간격 */
  lobbyPruneMs?: number;
}

const randomKey = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `lobby-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

export const createSupabaseAdapter = (supabase: SupabaseClient, options: SupabaseAdapterOptions = {}): RealtimeAdapter => {
  const now = options.now ?? (() => Date.now());

  const lobby = createSupabaseLobby(supabase, {
    now,
    key: options.lobbyKey ?? randomKey,
    idleMs: options.lobbyIdleMs ?? 5000,
    pruneMs: options.lobbyPruneMs ?? 10_000,
  });

  return {
    mode: "supabase",
    lobby,
    join: (roomCode, initial, joinOptions = {}) =>
      createSupabasePresenceChannel(
        supabase,
        { topic: channelName(roomCode), event: BROADCAST_EVENT, parse: parseDuelEvent },
        initial,
        { now, settleMs: options.settleMs, notFoundMs: options.notFoundMs, allowCreate: joinOptions.allowCreate },
      ),
  };
};
