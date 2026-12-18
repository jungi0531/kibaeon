/**
 * 배터리 쟁탈전 실시간 채널. 대결 어댑터와 같은 공통 채널(presence-channel.ts)이지만 채널·이벤트가 따로다.
 * - Supabase: 채널 `battery:{code}` 의 presence + broadcast(이벤트 이름 "battery"). DB 는 쓰지 않는다.
 * - 데모(키 없음): BroadcastChannel `kibaeon:battery:{code}` 로 같은 브라우저 탭끼리.
 * 로비 방 목록(lobby 채널)에는 올리지 않는다. 컴포넌트는 joinBatteryChannel 만 쓴다.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase/client";
import { BATTERY_BROADCAST_EVENT, parseBatteryEvent, batteryChannelName, type BatteryEvent } from "@/lib/battery/protocol";
import {
  createDemoPresenceChannel,
  createSupabasePresenceChannel,
  type DemoChannelOptions,
  type SupabaseChannelOptions,
} from "./presence-channel";
import type { JoinOptions, LocalPresence, PresenceChannel } from "./types";

export type BatteryChannel = PresenceChannel<BatteryEvent>;

export const createSupabaseBatteryChannel = (
  supabase: SupabaseClient,
  code: string,
  initial: LocalPresence,
  options: SupabaseChannelOptions = {},
): BatteryChannel =>
  createSupabasePresenceChannel(supabase, { topic: batteryChannelName(code), event: BATTERY_BROADCAST_EVENT, parse: parseBatteryEvent }, initial, options);

export const createDemoBatteryChannel = (code: string, initial: LocalPresence, options: DemoChannelOptions = {}): BatteryChannel =>
  createDemoPresenceChannel({ topic: `kibaeon:battery:${code}`, event: BATTERY_BROADCAST_EVENT, parse: parseBatteryEvent }, initial, options);

/** Supabase 설정이 있으면 Supabase Realtime, 없으면 데모 */
export const joinBatteryChannel = (code: string, me: LocalPresence, options: JoinOptions = {}): BatteryChannel => {
  const supabase = getSupabaseClient();
  return supabase ? createSupabaseBatteryChannel(supabase, code, me, options) : createDemoBatteryChannel(code, me, options);
};
