/**
 * Supabase Realtime 어댑터: 채널 `room:{code}` 의 presence(접속자) + broadcast(경기 이벤트).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BROADCAST_EVENT,
  channelName,
  parseDuelEvent,
  parsePresenceMeta,
  type DuelEvent,
  type PresenceMeta,
} from "@/lib/duel/protocol";
import { createEmitter } from "./emitter";
import type { ConnectionStatus, RealtimeAdapter, RealtimeRoom } from "./types";

export const createSupabaseAdapter = (supabase: SupabaseClient): RealtimeAdapter => ({
  mode: "supabase",
  join(roomCode, initialMe): RealtimeRoom {
    const presence = createEmitter<PresenceMeta[]>();
    const events = createEmitter<DuelEvent>();
    const status = createEmitter<ConnectionStatus>();
    let me = initialMe;
    let subscribed = false;
    let closed = false;

    const channel = supabase.channel(channelName(roomCode), {
      config: { presence: { key: me.playerId }, broadcast: { self: false, ack: false } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        const members = Object.values(state)
          .flat()
          .map((entry) => parsePresenceMeta(entry))
          .filter((m): m is PresenceMeta => m !== null);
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
          void channel.track({ ...me });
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
      if (document.visibilityState === "visible" && subscribed) void channel.track({ ...me });
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);

    return {
      updatePresence(meta) {
        me = meta;
        if (subscribed) void channel.track({ ...meta });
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
});
