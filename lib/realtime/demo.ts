/**
 * 데모 어댑터: Supabase 키가 없을 때 BroadcastChannel 로 같은 브라우저의 탭끼리 연결한다.
 * presence 는 heartbeat 로 흉내 낸다 — 주기적으로 내 상태를 알리고, 일정 시간 소식이 없으면 나간 것으로 본다.
 */
import {
  BROADCAST_EVENT,
  arrivalStamp,
  parseDuelEvent,
  parsePresenceMeta,
  type DuelEvent,
  type PresenceMeta,
} from "@/lib/duel/protocol";
import { createDemoLobby } from "./demo-lobby";
import { createEmitter } from "./emitter";
import type { ConnectionStatus, LocalPresence, RealtimeAdapter, RealtimeRoom } from "./types";

export interface DemoOptions {
  heartbeatMs?: number;
  /** 이 시간 동안 heartbeat 가 없으면 이탈 */
  timeoutMs?: number;
  /** 입장 후 기존 접속자의 응답을 기다리는 시간(이 뒤에 입장 시각을 정한다) */
  settleMs?: number;
  now?: () => number;
}

type Wire =
  | { kind: "hello"; meta: PresenceMeta | null }
  | { kind: "presence"; meta: PresenceMeta }
  | { kind: "bye"; playerId: string }
  | { kind: "event"; event: string; payload: DuelEvent };

export type Seen = ReadonlyMap<string, { meta: PresenceMeta; lastSeen: number }>;

/** heartbeat 시각 기준으로 오래된 사람을 뺀다 */
export const pruneStale = (seen: Seen, now: number, timeoutMs: number): Map<string, { meta: PresenceMeta; lastSeen: number }> =>
  new Map([...seen].filter(([, v]) => now - v.lastSeen < timeoutMs));

/** 다른 탭의 presence 를 기록 */
export const notePresence = (seen: Seen, meta: PresenceMeta, now: number): Map<string, { meta: PresenceMeta; lastSeen: number }> =>
  new Map(seen).set(meta.playerId, { meta, lastSeen: now });

export const createDemoAdapter = (options: DemoOptions = {}): RealtimeAdapter => {
  const heartbeatMs = options.heartbeatMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 3000;
  const settleMs = options.settleMs ?? 150;
  const now = options.now ?? (() => Date.now());

  return {
    mode: "demo",
    lobby: () => createDemoLobby({ heartbeatMs, timeoutMs, settleMs, now }),
    join(roomCode, initial): RealtimeRoom {
      const channel = new BroadcastChannel(`kibaeon:room:${roomCode}`);
      const presence = createEmitter<PresenceMeta[]>();
      const events = createEmitter<DuelEvent>();
      const status = createEmitter<ConnectionStatus>();
      let local: LocalPresence = initial;
      let joinedAt: number | null = null; // 정해지기 전엔 아직 입장 전
      let others = new Map<string, { meta: PresenceMeta; lastSeen: number }>();
      let closed = false;

      const myMeta = (): PresenceMeta | null => (joinedAt === null ? null : { ...local, joinedAt });
      const post = (msg: Wire) => {
        if (!closed) channel.postMessage(msg);
      };
      const announce = () => {
        const meta = myMeta();
        if (meta) post({ kind: "presence", meta });
      };
      const emitPresence = () => {
        const meta = myMeta();
        if (meta) presence.emit([meta, ...[...others.values()].map((v) => v.meta)]);
      };

      channel.onmessage = (e: MessageEvent<Wire>) => {
        const msg = e.data;
        if (!msg || typeof msg !== "object" || closed) return;
        if (msg.kind === "hello") {
          announce(); // 새로 온 사람에게 내 상태를 바로 알려 준다
          const meta = parsePresenceMeta(msg.meta);
          if (meta && meta.playerId !== local.playerId) others = notePresence(others, meta, now());
          emitPresence();
        } else if (msg.kind === "presence") {
          const meta = parsePresenceMeta(msg.meta);
          if (!meta || meta.playerId === local.playerId) return;
          others = notePresence(others, meta, now());
          emitPresence();
        } else if (msg.kind === "bye") {
          if (others.delete(msg.playerId)) emitPresence();
        } else if (msg.kind === "event" && msg.event === BROADCAST_EVENT) {
          const event = parseDuelEvent(msg.payload);
          if (event) events.emit(event);
        }
      };

      const heartbeat = setInterval(() => {
        announce();
        const pruned = pruneStale(others, now(), timeoutMs);
        if (pruned.size !== others.size) {
          others = pruned;
          emitPresence();
        }
      }, heartbeatMs);

      const onPageHide = () => post({ kind: "bye", playerId: local.playerId });
      if (typeof window !== "undefined") window.addEventListener("pagehide", onPageHide);

      // 1) 입장 알림 → 2) 기존 접속자 응답을 잠깐 모은 뒤 그들보다 뒤로 입장 시각을 정한다
      post({ kind: "hello", meta: null });
      const settle = setTimeout(() => {
        joinedAt = arrivalStamp(now(), [...others.values()].map((v) => v.meta));
        const meta = myMeta();
        if (meta) post({ kind: "hello", meta });
        status.emit("connected");
        emitPresence();
      }, settleMs);

      return {
        updatePresence(next) {
          local = next;
          announce();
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
          post({ kind: "bye", playerId: local.playerId });
          closed = true;
          clearInterval(heartbeat);
          clearTimeout(settle);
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
