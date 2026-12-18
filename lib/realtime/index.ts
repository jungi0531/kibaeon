import { getSupabaseClient } from "@/lib/supabase/client";
import { createDemoAdapter } from "./demo";
import { createSupabaseAdapter } from "./supabase";
import type { RealtimeAdapter } from "./types";

export type {
  ChannelStatus,
  ConnectionStatus,
  JoinOptions,
  LobbyChannel,
  LocalPresence,
  RealtimeAdapter,
  RealtimeMode,
  RealtimeRoom,
} from "./types";

let adapter: RealtimeAdapter | null = null;

/** Supabase 설정이 있으면 Supabase Realtime, 없으면 데모(BroadcastChannel) */
export const getRealtimeAdapter = (): RealtimeAdapter => {
  if (adapter) return adapter;
  const supabase = getSupabaseClient();
  adapter = supabase ? createSupabaseAdapter(supabase) : createDemoAdapter();
  return adapter;
};
