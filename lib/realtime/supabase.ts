/**
 * Supabase Realtime 어댑터: 채널 `room:{code}` 의 presence(접속자) + broadcast(경기 이벤트).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BROADCAST_EVENT,
  arrivalStamp,
  channelName,
  parseDuelEvent,
  parsePresenceMeta,
  type DuelEvent,
  type PresenceMeta,
} from "@/lib/duel/protocol";
import { createEmitter } from "./emitter";
import { createSupabaseLobby } from "./supabase-lobby";
import type { ConnectionStatus, RealtimeAdapter, RealtimeRoom } from "./types";

export interface SupabaseAdapterOptions {
  now?: () => number;
  /** 첫 presence 상태가 오지 않을 때 기다리는 최대 시간 */
  settleMs?: number;
  /** 로비 presence key 생성(기본: 무작위) */
  lobbyKey?: () => string;
  /** 로비 채널을 마지막 사용처가 떠난 뒤 지우기까지 기다리는 시간 */
  lobbyIdleMs?: number;
}

const randomKey = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `lobby-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

/** presenceState() → 검증된 접속자 목록 */
export const presenceMembers = (state: Record<string, unknown[]>): PresenceMeta[] =>
  Object.values(state)
    .flat()
    .map((entry) => parsePresenceMeta(entry))
    .filter((m): m is PresenceMeta => m !== null);

export const createSupabaseAdapter = (supabase: SupabaseClient, options: SupabaseAdapterOptions = {}): RealtimeAdapter => {
  const now = options.now ?? (() => Date.now());
  const settleMs = options.settleMs ?? 1500;

  const lobby = createSupabaseLobby(supabase, {
    now,
    key: options.lobbyKey ?? randomKey,
    idleMs: options.lobbyIdleMs ?? 5000,
  });

  return {
    mode: "supabase",
    lobby,
    join(roomCode, initial): RealtimeRoom {
      const presence = createEmitter<PresenceMeta[]>();
      const events = createEmitter<DuelEvent>();
      const status = createEmitter<ConnectionStatus>();
      let local = initial;
      let joinedAt: number | null = null;
      let subscribed = false;
      let closed = false;
      let settleTimer: ReturnType<typeof setTimeout> | null = null;

      const channel = supabase.channel(channelName(roomCode), {
        config: { presence: { key: local.playerId }, broadcast: { self: false, ack: false } },
      });

      const track = () => {
        if (subscribed && joinedAt !== null) void channel.track({ ...local, joinedAt });
      };

      /** 첫 입장: 기존 접속자보다 뒤로 입장 시각을 정한 뒤 track */
      const settle = (members: PresenceMeta[]) => {
        if (joinedAt !== null || !subscribed) return;
        if (settleTimer !== null) clearTimeout(settleTimer);
        settleTimer = null;
        joinedAt = arrivalStamp(now(), members.filter((m) => m.playerId !== local.playerId));
        track();
      };

      channel
        .on("presence", { event: "sync" }, () => {
          const members = presenceMembers(channel.presenceState());
          settle(members);
          presence.emit(members);
        })
        .on("broadcast", { event: BROADCAST_EVENT }, ({ payload }) => {
          const event = parseDuelEvent(payload);
          if (event) events.emit(event);
        })
        .subscribe((s) => {
          if (closed) return;
          if (s === "SUBSCRIBED") {
            subscribed = true;
            status.emit("connected");
            if (joinedAt !== null) {
              track(); // 재연결: 같은 입장 시각으로 다시 등록
            } else {
              settleTimer = setTimeout(() => settle(presenceMembers(channel.presenceState())), settleMs);
            }
          } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
            // supabase-js 가 자동으로 다시 붙는다. 다시 SUBSCRIBED 되면 presence 를 재등록한다.
            subscribed = false;
            status.emit("reconnecting");
          } else if (s === "CLOSED") {
            subscribed = false;
            status.emit("closed");
          }
        });

      status.emit("connecting");

      // 모바일에서 탭이 백그라운드에 있다가 돌아오면 presence 를 다시 알린다
      const onVisible = () => {
        if (document.visibilityState === "visible") track();
      };
      if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);

      return {
        updatePresence(next) {
          local = next;
          track();
        },
        onPresence: presence.on,
        onEvent: events.on,
        onStatus: status.on,
        send(event) {
          if (!subscribed) return;
          void channel.send({ type: "broadcast", event: BROADCAST_EVENT, payload: event });
        },
        async leave() {
          if (closed) return;
          closed = true;
          if (settleTimer !== null) clearTimeout(settleTimer);
          if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
          presence.clear();
          events.clear();
          status.clear();
          try {
            await channel.untrack();
          } catch {
            // 이미 끊긴 경우 무시
          }
          await supabase.removeChannel(channel);
        },
      };
    },
  };
};
