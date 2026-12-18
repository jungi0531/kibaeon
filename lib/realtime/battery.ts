/**
 * 배터리 쟁탈전 실시간 채널. 대결 어댑터(supabase.ts / demo.ts)와 같은 방식이지만 채널·이벤트가 따로다.
 * - Supabase: 채널 `battery:{code}` 의 presence + broadcast(이벤트 이름 "battery"). DB 는 쓰지 않는다.
 * - 데모(키 없음): BroadcastChannel `kibaeon:battery:{code}` 로 같은 브라우저 탭끼리.
 * 로비 방 목록(lobby 채널)에는 올리지 않는다. 컴포넌트는 joinBatteryChannel 만 쓴다.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { arrivalStamp, parsePresenceMeta, type PresenceMeta } from "@/lib/duel/protocol";
import { getSupabaseClient } from "@/lib/supabase/client";
import { BATTERY_BROADCAST_EVENT, parseBatteryEvent, batteryChannelName, type BatteryEvent } from "@/lib/battery/protocol";
import { notePresence, pruneStale } from "./demo";
import { createEmitter } from "./emitter";
import { presenceMembers } from "./supabase";
import type { ConnectionStatus, LocalPresence } from "./types";

export interface BatteryChannel {
  updatePresence: (me: LocalPresence) => void;
  onPresence: (listener: (members: PresenceMeta[]) => void) => () => void;
  onEvent: (listener: (event: BatteryEvent) => void) => () => void;
  onStatus: (listener: (status: ConnectionStatus) => void) => () => void;
  send: (event: BatteryEvent) => void;
  leave: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Supabase

export const createSupabaseBatteryChannel = (
  supabase: SupabaseClient,
  code: string,
  initial: LocalPresence,
  options: { now?: () => number; settleMs?: number } = {},
): BatteryChannel => {
  const now = options.now ?? (() => Date.now());
  const settleMs = options.settleMs ?? 1500;
  const presence = createEmitter<PresenceMeta[]>();
  const events = createEmitter<BatteryEvent>();
  const status = createEmitter<ConnectionStatus>();
  let local = initial;
  let joinedAt: number | null = null;
  let subscribed = false;
  let closed = false;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;

  const channel = supabase.channel(batteryChannelName(code), {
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
    .on("broadcast", { event: BATTERY_BROADCAST_EVENT }, ({ payload }) => {
      const event = parseBatteryEvent(payload);
      if (event) events.emit(event);
    })
    .subscribe((s) => {
      if (closed) return;
      if (s === "SUBSCRIBED") {
        subscribed = true;
        status.emit("connected");
        if (joinedAt !== null) track();
        else settleTimer = setTimeout(() => settle(presenceMembers(channel.presenceState())), settleMs);
      } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
        subscribed = false;
        status.emit("reconnecting");
      } else if (s === "CLOSED") {
        subscribed = false;
        status.emit("closed");
      }
    });
  status.emit("connecting");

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
      void channel.send({ type: "broadcast", event: BATTERY_BROADCAST_EVENT, payload: event });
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
};

// ---------------------------------------------------------------------------
// 데모(BroadcastChannel)

type Wire =
  | { kind: "hello"; meta: unknown }
  | { kind: "presence"; meta: unknown }
  | { kind: "bye"; playerId: unknown }
  | { kind: "event"; payload: unknown };

const isWire = (v: unknown): v is Wire => typeof v === "object" && v !== null && "kind" in v;

export const createDemoBatteryChannel = (
  code: string,
  initial: LocalPresence,
  options: { heartbeatMs?: number; timeoutMs?: number; settleMs?: number; now?: () => number } = {},
): BatteryChannel => {
  const heartbeatMs = options.heartbeatMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 3000;
  const settleMs = options.settleMs ?? 150;
  const now = options.now ?? (() => Date.now());
  const channel = new BroadcastChannel(`kibaeon:battery:${code}`);
  const presence = createEmitter<PresenceMeta[]>();
  const events = createEmitter<BatteryEvent>();
  const status = createEmitter<ConnectionStatus>();
  let local = initial;
  let joinedAt: number | null = null;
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
  const note = (raw: unknown) => {
    const meta = parsePresenceMeta(raw);
    if (!meta || meta.playerId === local.playerId) return false;
    others = notePresence(others, meta, now());
    return true;
  };

  channel.onmessage = (e: MessageEvent<unknown>) => {
    const msg = e.data;
    if (!isWire(msg) || closed) return;
    if (msg.kind === "hello") {
      announce(); // 새로 온 사람에게 내 상태를 바로 알려 준다
      note(msg.meta);
      emitPresence();
    } else if (msg.kind === "presence") {
      if (note(msg.meta)) emitPresence();
    } else if (msg.kind === "bye") {
      if (typeof msg.playerId === "string" && others.delete(msg.playerId)) emitPresence();
    } else if (msg.kind === "event") {
      const event = parseBatteryEvent(msg.payload);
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

  post({ kind: "hello", meta: null });
  const settle = setTimeout(() => {
    joinedAt = arrivalStamp(now(), [...others.values()].map((v) => v.meta));
    post({ kind: "hello", meta: myMeta() });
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
      post({ kind: "event", payload: event });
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
};

/** Supabase 설정이 있으면 Supabase Realtime, 없으면 데모 */
export const joinBatteryChannel = (code: string, me: LocalPresence): BatteryChannel => {
  const supabase = getSupabaseClient();
  return supabase ? createSupabaseBatteryChannel(supabase, code, me) : createDemoBatteryChannel(code, me);
};
