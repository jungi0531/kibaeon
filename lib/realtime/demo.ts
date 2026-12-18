/**
 * 데모 어댑터: Supabase 키가 없을 때 BroadcastChannel 로 같은 브라우저의 탭끼리 연결한다.
 * presence 는 heartbeat 로 흉내 낸다 — 주기적으로 내 상태를 알리고, 일정 시간 소식이 없으면 나간 것으로 본다.
 * 채널 동작은 presence-channel.ts 가 대결·배터리·퀴즈 공통으로 맡는다.
 */
import { BROADCAST_EVENT, parseDuelEvent } from "@/lib/duel/protocol";
import { createDemoLobby } from "./demo-lobby";
import { createDemoPresenceChannel } from "./presence-channel";
import type { RealtimeAdapter } from "./types";

export { notePresence, pruneStale, type Seen } from "./presence-channel";

export interface DemoOptions {
  heartbeatMs?: number;
  /** 이 시간 동안 heartbeat 가 없으면 이탈 */
  timeoutMs?: number;
  /** 입장 후 기존 접속자의 응답을 기다리는 시간(이 뒤에 입장 시각을 정한다) */
  settleMs?: number;
  /** (allowCreate=false) 다른 접속자를 기다리는 시간. 지나면 없는 방 */
  notFoundMs?: number;
  now?: () => number;
}

export const createDemoAdapter = (options: DemoOptions = {}): RealtimeAdapter => {
  const heartbeatMs = options.heartbeatMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 3000;
  const settleMs = options.settleMs ?? 150;
  const now = options.now ?? (() => Date.now());

  return {
    mode: "demo",
    lobby: () => createDemoLobby({ heartbeatMs, timeoutMs, settleMs, now }),
    join: (roomCode, initial, joinOptions = {}) =>
      createDemoPresenceChannel({ topic: `kibaeon:room:${roomCode}`, event: BROADCAST_EVENT, parse: parseDuelEvent }, initial, {
        heartbeatMs,
        timeoutMs,
        settleMs,
        notFoundMs: options.notFoundMs,
        now,
        allowCreate: joinOptions.allowCreate,
      }),
  };
};
