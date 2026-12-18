/**
 * 사자성어 단어 퀴즈전 실시간 채널.
 * - Supabase: 채널 `quiz:{code}` 의 presence + broadcast(이벤트 이름 "quiz"). DB 미사용.
 * - 데모(키 없음): BroadcastChannel `kibaeon:quiz:{code}` 로 같은 브라우저 탭끼리 통신.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { arrivalStamp, parsePresenceMeta, type PresenceMeta } from "@/lib/duel/protocol";
import { QUIZ_BROADCAST_EVENT, parseQuizEvent, quizChannelName, type QuizEvent } from "@/lib/quiz/protocol";
import { getSupabaseClient } from "@/lib/supabase/client";
import { notePresence, pruneStale } from "./demo";
import { createEmitter } from "./emitter";
import { presenceMembers } from "./supabase";
import type { ConnectionStatus, LocalPresence } from "./types";

export interface QuizChannel {
  updatePresence: (me: LocalPresence) => void;
  onPresence: (listener: (members: PresenceMeta[]) => void) => () => void;
  onEvent: (listener: (event: QuizEvent) => void) => () => void;
  onStatus: (listener: (status: ConnectionStatus) => void) => () => void;
  send: (event: QuizEvent) => void;
  leave: () => Promise<void>;
}

export const createSupabaseQuizChannel = (
  supabase: SupabaseClient,
  code: string,
  initial: LocalPresence,
  options: { now?: () => number; settleMs?: number } = {},
): QuizChannel => {
  const now = options.now ?? (() => Date.now());
  const settleMs = options.settleMs ?? 1500;
  const presence = createEmitter<PresenceMeta[]>();
  const events = createEmitter<QuizEvent>();
  const status = createEmitter<ConnectionStatus>();
  let local = initial;
  let joinedAt: number | null = null;
  let subscribed = false;
  let closed = false;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;

  const channel = supabase.channel(quizChannelName(code), {
    config: { presence: { key: local.playerId }, broadcast: { self: false, ack: false } },
  });

  const track = () => {
    if (subscribed && joinedAt !== null) void channel.track({ ...local, joinedAt });
  };

  const settle = (members: PresenceMeta[]) => {
    if (joinedAt !== null || !subscribed) return;
    if (settleTimer !== null) clearTimeout(settleTimer);
    settleTimer = null;
    joinedAt = arrivalStamp(
      now(),
      members.filter((m) => m.playerId !== local.playerId),
    );
    track();
  };

  channel
    .on("presence", { event: "sync" }, () => {
      const members = presenceMembers(channel.presenceState());
      settle(members);
      presence.emit(members);
    })
    .on("broadcast", { event: QUIZ_BROADCAST_EVENT }, ({ payload }) => {
      const event = parseQuizEvent(payload);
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
      void channel.send({ type: "broadcast", event: QUIZ_BROADCAST_EVENT, payload: event });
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

type Wire =
  | { kind: "hello"; meta: unknown }
  | { kind: "presence"; meta: unknown }
  | { kind: "bye"; playerId: unknown }
  | { kind: "event"; payload: unknown };

const isWire = (v: unknown): v is Wire => typeof v === "object" && v !== null && "kind" in v;

export const createDemoQuizChannel = (
  code: string,
  initial: LocalPresence,
  options: { heartbeatMs?: number; timeoutMs?: number; settleMs?: number; now?: () => number } = {},
): QuizChannel => {
  const heartbeatMs = options.heartbeatMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 3000;
  const settleMs = options.settleMs ?? 150;
  const now = options.now ?? (() => Date.now());
  const channel = new BroadcastChannel("kibaeon:quiz:" + code);
  const presence = createEmitter<PresenceMeta[]>();
  const events = createEmitter<QuizEvent>();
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
      announce();
      note(msg.meta);
      emitPresence();
    } else if (msg.kind === "presence") {
      if (note(msg.meta)) emitPresence();
    } else if (msg.kind === "bye") {
      if (typeof msg.playerId === "string" && others.delete(msg.playerId)) emitPresence();
    } else if (msg.kind === "event") {
      const event = parseQuizEvent(msg.payload);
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
    joinedAt = arrivalStamp(
      now(),
      [...others.values()].map((v) => v.meta),
    );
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

export const joinQuizChannel = (code: string, me: LocalPresence): QuizChannel => {
  const supabase = getSupabaseClient();
  return supabase ? createSupabaseQuizChannel(supabase, code, me) : createDemoQuizChannel(code, me);
};
