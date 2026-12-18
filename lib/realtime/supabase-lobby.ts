/**
 * Supabase 로비 채널: presence 채널 "lobby". 방을 만든 사람만 track 하고, 모두가 sync 로 목록을 받는다.
 *
 * supabase-js 의 channel(topic) 은 같은 topic 이 남아 있으면 그 채널을 돌려준다.
 * 페이지를 옮길 때(로비 → 방) 지우는 중인 채널을 다시 받지 않도록, 한 탭에서는 채널 하나를 나눠 쓰고
 * 마지막 사용처가 떠난 뒤 잠시(idleMs) 기다렸다가 지운다. 지우는 중이면 다 지운 뒤 새로 만든다.
 *
 * 유령 방 정리:
 * - 탭을 닫으면(pagehide) 알리던 방을 바로 untrack 한다.
 * - sync 가 더 오지 않아도 pruneMs 마다 지금 시각으로 다시 걸러, 오래된(갱신이 끊긴) 방을 목록에서 뺀다.
 */
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { LOBBY_CHANNEL, dropStaleEntries, lobbyEntriesFromPresence, sameLobbyEntries, type LobbyEntry } from "@/lib/lobby/listing";
import { createEmitter } from "./emitter";
import type { LobbyChannel } from "./types";

export interface SupabaseLobbyOptions {
  now: () => number;
  /** presence key(탭마다 다르게) */
  key: () => string;
  idleMs: number;
  /** 오래된 항목을 다시 거르는 간격 */
  pruneMs: number;
}

interface Handle {
  entry: LobbyEntry | null;
  entries: ReturnType<typeof createEmitter<LobbyEntry[]>>;
}

interface Hub {
  channel: RealtimeChannel | null;
  subscribed: boolean;
  tracking: boolean;
  latest: LobbyEntry[] | null;
  handles: Set<Handle>;
  idleTimer: ReturnType<typeof setTimeout> | null;
  pruneTimer: ReturnType<typeof setInterval>;
  onVisible: () => void;
  onPageHide: () => void;
}

/** 지금 알릴 항목: 가장 나중에 붙은 사용처의 값 우선 */
const desiredEntry = (hub: Hub): LobbyEntry | null =>
  [...hub.handles].reduce<LobbyEntry | null>((found, h) => h.entry ?? found, null);

export const createSupabaseLobby = (supabase: SupabaseClient, options: SupabaseLobbyOptions) => {
  let hub: Hub | null = null;
  let removing: Promise<unknown> | null = null;

  const push = (h: Hub) => {
    if (!h.channel || !h.subscribed) return;
    const entry = desiredEntry(h);
    if (entry) {
      h.tracking = true;
      void h.channel.track({ ...entry });
    } else if (h.tracking) {
      h.tracking = false;
      void h.channel.untrack().catch(() => {});
    }
  };

  /** 지금 시각 기준 목록(채널이 있으면 presence 에서 다시, 없으면 캐시를 다시 거른다). 받은 적이 없으면 null */
  const currentEntries = (h: Hub): LobbyEntry[] | null => {
    if (h.latest === null) return null;
    return h.channel ? lobbyEntriesFromPresence(h.channel.presenceState(), options.now()) : dropStaleEntries(h.latest, options.now());
  };

  const publish = (h: Hub, list: LobbyEntry[]) => {
    h.latest = list;
    h.handles.forEach((handle) => handle.entries.emit(list));
  };

  /** sync 없이 시간만 지나도 오래된 방이 빠지게: 목록이 바뀌었을 때만 다시 알린다 */
  const prune = (h: Hub) => {
    if (hub !== h || h.latest === null) return;
    const list = currentEntries(h);
    if (list && !sameLobbyEntries(list, h.latest)) publish(h, list);
  };

  const openChannel = (h: Hub) => {
    if (hub !== h) return; // 기다리는 사이 버려졌다
    const channel = supabase.channel(LOBBY_CHANNEL, { config: { presence: { key: options.key() } } });
    h.channel = channel;
    channel
      .on("presence", { event: "sync" }, () => {
        if (hub !== h) return;
        publish(h, lobbyEntriesFromPresence(channel.presenceState(), options.now()));
      })
      .subscribe((s) => {
        if (hub !== h) return;
        if (s === "SUBSCRIBED") {
          h.subscribed = true;
          push(h);
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          // 다시 SUBSCRIBED 되면 다시 track 한다
          h.subscribed = false;
        }
      });
  };

  const createHub = (): Hub => {
    const h: Hub = {
      channel: null,
      subscribed: false,
      tracking: false,
      latest: null,
      handles: new Set(),
      idleTimer: null,
      pruneTimer: setInterval(() => prune(h), options.pruneMs),
      onVisible: () => {
        if (document.visibilityState === "visible") push(h);
      },
      // 탭을 닫거나 다른 사이트로 떠나면 바로 내린다(돌아오면 visibilitychange 로 다시 알린다)
      onPageHide: () => {
        if (!h.channel || !h.tracking) return;
        h.tracking = false;
        void h.channel.untrack().catch(() => {});
      },
    };
    hub = h;
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", h.onVisible);
    if (typeof window !== "undefined") window.addEventListener("pagehide", h.onPageHide);
    if (removing) void removing.then(() => openChannel(h));
    else openChannel(h);
    return h;
  };

  const dispose = (h: Hub) => {
    if (hub === h) hub = null;
    clearInterval(h.pruneTimer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", h.onVisible);
    if (typeof window !== "undefined") window.removeEventListener("pagehide", h.onPageHide);
    const channel = h.channel;
    if (!channel) return;
    const done: Promise<unknown> = supabase.removeChannel(channel).catch(() => {});
    removing = done;
    void done.then(() => {
      if (removing === done) removing = null;
    });
  };

  return (): LobbyChannel => {
    const h = hub ?? createHub();
    if (h.idleTimer !== null) clearTimeout(h.idleTimer);
    h.idleTimer = null;
    const handle: Handle = { entry: null, entries: createEmitter<LobbyEntry[]>() };
    h.handles.add(handle);
    let left = false;

    return {
      advertise(entry) {
        if (left) return;
        handle.entry = entry;
        push(h);
      },
      onEntries(listener) {
        const off = handle.entries.on(listener);
        const list = left ? null : currentEntries(h);
        if (list) listener(list);
        return off;
      },
      async leave() {
        if (left) return;
        left = true;
        handle.entries.clear();
        h.handles.delete(handle);
        push(h);
        if (h.handles.size === 0 && hub === h) {
          h.idleTimer = setTimeout(() => dispose(h), options.idleMs);
        }
      },
    };
  };
};
