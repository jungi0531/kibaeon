/**
 * 데모 로비: BroadcastChannel "kibaeon:lobby" 로 같은 브라우저의 탭끼리 방 목록을 나눈다.
 * presence 는 heartbeat 로 흉내 낸다(room 데모와 같은 방식).
 */
import { lobbyEntriesFromPresence, type LobbyEntry } from "@/lib/lobby/listing";
import { createEmitter } from "./emitter";
import type { LobbyChannel } from "./types";

export const DEMO_LOBBY_CHANNEL = "kibaeon:lobby";

type Wire =
  | { kind: "lobby-hello" }
  | { kind: "lobby-entry"; id: string; entry: unknown }
  | { kind: "lobby-bye"; id: string };

export interface DemoLobbyOptions {
  heartbeatMs: number;
  timeoutMs: number;
  settleMs: number;
  now: () => number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const parseWire = (v: unknown): Wire | null => {
  if (!isObj(v)) return null;
  if (v.kind === "lobby-hello") return { kind: "lobby-hello" };
  if (typeof v.id !== "string" || !v.id) return null;
  if (v.kind === "lobby-entry") return { kind: "lobby-entry", id: v.id, entry: v.entry };
  if (v.kind === "lobby-bye") return { kind: "lobby-bye", id: v.id };
  return null;
};

const randomId = () => `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

export const createDemoLobby = (options: DemoLobbyOptions): LobbyChannel => {
  const { heartbeatMs, timeoutMs, settleMs, now } = options;
  const id = randomId();
  const channel = new BroadcastChannel(DEMO_LOBBY_CHANNEL);
  const entries = createEmitter<LobbyEntry[]>();
  let mine: LobbyEntry | null = null;
  let others = new Map<string, { entry: unknown; lastSeen: number }>();
  let ready = false;
  let closed = false;

  const post = (msg: Wire) => {
    if (!closed) channel.postMessage(msg);
  };
  const announce = () => {
    if (mine) post({ kind: "lobby-entry", id, entry: mine });
  };
  const current = (): LobbyEntry[] => {
    const state: Record<string, unknown[]> = Object.fromEntries([...others].map(([key, v]) => [key, [v.entry]]));
    if (mine) state[id] = [mine];
    return lobbyEntriesFromPresence(state, now());
  };
  const emit = () => {
    if (ready && !closed) entries.emit(current());
  };

  channel.onmessage = (e: MessageEvent<unknown>) => {
    const msg = parseWire(e.data);
    if (!msg || closed) return;
    if (msg.kind === "lobby-hello") {
      announce();
    } else if (msg.kind === "lobby-entry") {
      others = new Map(others).set(msg.id, { entry: msg.entry, lastSeen: now() });
      emit();
    } else if (others.has(msg.id)) {
      others = new Map(others);
      others.delete(msg.id);
      emit();
    }
  };

  const heartbeat = setInterval(() => {
    announce();
    const t = now();
    const pruned = new Map([...others].filter(([, v]) => t - v.lastSeen < timeoutMs));
    if (pruned.size !== others.size) {
      others = pruned;
      emit();
    }
  }, heartbeatMs);

  const onPageHide = () => post({ kind: "lobby-bye", id });
  if (typeof window !== "undefined") window.addEventListener("pagehide", onPageHide);

  post({ kind: "lobby-hello" });
  const settle = setTimeout(() => {
    ready = true;
    emit();
  }, settleMs);

  return {
    advertise(entry) {
      if (closed) return;
      mine = entry;
      if (entry) announce();
      else post({ kind: "lobby-bye", id });
      emit();
    },
    onEntries(listener) {
      const off = entries.on(listener);
      if (ready && !closed) listener(current());
      return off;
    },
    async leave() {
      if (closed) return;
      post({ kind: "lobby-bye", id });
      closed = true;
      clearInterval(heartbeat);
      clearTimeout(settle);
      if (typeof window !== "undefined") window.removeEventListener("pagehide", onPageHide);
      channel.close();
      entries.clear();
    },
  };
};
