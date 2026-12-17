/**
 * 데모 어댑터: Supabase 키가 없을 때 BroadcastChannel 로 같은 브라우저의 탭끼리 연결한다.
 * presence 는 heartbeat 로 흉내 낸다 — 주기적으로 내 상태를 알리고, 일정 시간 소식이 없으면 나간 것으로 본다.
 */
import { BROADCAST_EVENT, parseDuelEvent, parsePresenceMeta, type DuelEvent, type PresenceMeta } from "@/lib/duel/protocol";
import { createEmitter } from "./emitter";
import type { ConnectionStatus, RealtimeAdapter, RealtimeRoom } from "./types";

export interface DemoOptions {
  heartbeatMs?: number;
  /** 이 시간 동안 heartbeat 가 없으면 이탈 */
  timeoutMs?: number;
  now?: () => number;
}

type Wire =
  | { kind: "hello"; meta: PresenceMeta }
  | { kind: "presence"; meta: PresenceMeta }
  | { kind: "bye"; playerId: string }
  | { kind: "event"; event: string; payload: DuelEvent };

/** heartbeat 시각 기준으로 오래된 사람을 뺀다 (순수 함수) */
export const pruneStale = (
  seen: ReadonlyMap<string, { meta: PresenceMeta; lastSeen: number }>,
  now: number,
  timeoutMs: number,
): Map<string, { meta: PresenceMeta; lastSeen: number }> =>
  new Map([...seen].filter(([, v]) => now - v.lastSeen < timeoutMs));

export const createDemoAdapter = (options: DemoOptions = {}): RealtimeAdapter => {
  const heartbeatMs = options.heartbeatMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 3000;
  const now = options.now ?? (() => Date.now());

  return {
    mode: "demo",
    join(roomCode, initialMe): RealtimeRoom {
      const channel = new BroadcastChannel(`kibaeon:room:${roomCode}`);
      const presence = createEmitter<PresenceMeta[]>();
      const events = createEmitter<DuelEvent>();
      const status = createEmitter<ConnectionStatus>();
      let me = initialMe;
      let others = new Map<string, { meta: PresenceMeta; lastSeen: number }>();
      let closed = false;

      const post = (msg: Wire) => {
        if (!closed) channel.postMessage(msg);
      };
      const emitPresence = () => presence.emit([me, ...[...others.values()].map((v) => v.meta)]);

      channel.onmessage = (e: MessageEvent<Wire>) => {
        const msg = e.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.kind === "hello" || msg.kind === "presence") {
          const meta = parsePresenceMeta(msg.meta);
          if (!meta || meta.playerId === me.playerId) return;
          others = new Map(others).set(meta.playerId, { meta, lastSeen: now() });
          if (msg.kind === "hello") post({ kind: "presence", meta: me });
          emitPresence();
        } else if (msg.kind === "bye") {
          if (others.delete(msg.playerId)) emitPresence();
        } else if (msg.kind === "event" && msg.event === BROADCAST_EVENT) {
          const event = parseDuelEvent(msg.payload);
          if (event) events.emit(event);
        }
      };

      const timer = setInterval(() => {
        post({ kind: "presence", meta: me });
        const pruned = pruneStale(others, now(), timeoutMs);
        if (pruned.size !== others.size) {
          others = pruned;
          emitPresence();
        }
      }, heartbeatMs);

      const onPageHide = () => post({ kind: "bye", playerId: me.playerId });
      if (typeof window !== "undefined") window.addEventListener("pagehide", onPageHide);

      // 구독자가 붙을 시간을 준 뒤 입장 알림
      queueMicrotask(() => {
        if (closed) return;
        post({ kind: "hello", meta: me });
        status.emit("connected");
        emitPresence();
      });

      return {
        updatePresence(meta) {
          me = meta;
          post({ kind: "presence", meta });
          emitPresence();
        },
        onPresence: presence.on,
        onEvent: events.on,
        onStatus: status.on,
        send(event) {
          post({ kind: "event", event: BROADCAST_EVENT, payload: event });
        },
        async leave() {
          if (closed) return;
          post({ kind: "bye", playerId: me.playerId });
          closed = true;
          clearInterval(timer);
          if (typeof window !== "undefined") window.removeEventListener("pagehide", onPageHide);
          channel.close();
          status.emit("closed");
          presence.clear();
          events.clear();
          status.clear();
        },
      };
    },
  };
};
