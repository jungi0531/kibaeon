/**
 * 방 채널 공통 구현(대결·배터리·퀴즈가 같이 쓴다). 채널 이름·이벤트 이름·이벤트 검증만 다르다.
 * - Supabase: presence(접속자) + broadcast(경기 이벤트).
 * - 데모(키 없음): BroadcastChannel 로 같은 브라우저 탭끼리. presence 는 heartbeat 로 흉내 낸다.
 *
 * 입장(lib/realtime/admission.ts):
 * - allowCreate(기본 true): 기존처럼 첫 presence 상태(또는 settleMs)를 보고 바로 입장한다.
 * - allowCreate=false: 다른 접속자가 보이면 바로 입장, notFoundMs 동안 아무도 없으면 track 하지 않고
 *   채널을 닫은 뒤 "not-found" 를 알린다(없는 방 코드로 빈 방이 생기지 않게).
 * - 한 번 입장한 뒤 끊겼다 다시 붙으면 같은 입장 시각으로 다시 등록한다(혼자 남았어도).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { arrivalStamp, parsePresenceMeta, type PresenceMeta } from "@/lib/duel/protocol";
import { decideAdmission, hasOtherMembers } from "./admission";
import { createEmitter } from "./emitter";
import type { ChannelStatus, JoinOptions, LocalPresence, PresenceChannel } from "./types";

/** 한 모드의 채널 규격 */
export interface ChannelSpec<E> {
  /** Supabase 채널 이름 또는 BroadcastChannel 이름 */
  topic: string;
  /** broadcast 이벤트 이름 */
  event: string;
  /** 믿을 수 없는 값 → 이벤트(이상하면 null) */
  parse: (raw: unknown) => E | null;
}

/** 없는 방으로 볼 때까지 기다리는 시간(방장이 잠깐 새로고침하는 사이 들어온 경우 대비) */
export const SUPABASE_NOT_FOUND_MS = 3000;
export const DEMO_NOT_FOUND_MS = 1500;

/** presenceState() → 검증된 접속자 목록 */
export const presenceMembers = (state: Record<string, unknown[]>): PresenceMeta[] =>
  Object.values(state)
    .flat()
    .map((entry) => parsePresenceMeta(entry))
    .filter((m): m is PresenceMeta => m !== null);

export type Seen = ReadonlyMap<string, { meta: PresenceMeta; lastSeen: number }>;

/** heartbeat 시각 기준으로 오래된 사람을 뺀다 */
export const pruneStale = (seen: Seen, now: number, timeoutMs: number): Map<string, { meta: PresenceMeta; lastSeen: number }> =>
  new Map([...seen].filter(([, v]) => now - v.lastSeen < timeoutMs));

/** 다른 탭의 presence 를 기록 */
export const notePresence = (seen: Seen, meta: PresenceMeta, now: number): Map<string, { meta: PresenceMeta; lastSeen: number }> =>
  new Map(seen).set(meta.playerId, { meta, lastSeen: now });

const addWindowListener = (type: "pagehide", listener: () => void) => {
  if (typeof window !== "undefined") window.addEventListener(type, listener);
};
const removeWindowListener = (type: "pagehide", listener: () => void) => {
  if (typeof window !== "undefined") window.removeEventListener(type, listener);
};

// ---------------------------------------------------------------------------
// Supabase

export interface SupabaseChannelOptions extends JoinOptions {
  now?: () => number;
  /** (allowCreate) 첫 presence 상태가 오지 않을 때 기다리는 최대 시간 */
  settleMs?: number;
  /** (allowCreate=false) 다른 접속자를 기다리는 시간. 지나면 없는 방 */
  notFoundMs?: number;
}

export const createSupabasePresenceChannel = <E>(
  supabase: SupabaseClient,
  spec: ChannelSpec<E>,
  initial: LocalPresence,
  options: SupabaseChannelOptions = {},
): PresenceChannel<E> => {
  const now = options.now ?? (() => Date.now());
  const allowCreate = options.allowCreate ?? true;
  const waitMs = allowCreate ? (options.settleMs ?? 1500) : (options.notFoundMs ?? SUPABASE_NOT_FOUND_MS);
  const presence = createEmitter<PresenceMeta[]>();
  const events = createEmitter<E>();
  const status = createEmitter<ChannelStatus>();
  let local = initial;
  let joinedAt: number | null = null;
  let subscribed = false;
  let closed = false;
  let waitTimer: ReturnType<typeof setTimeout> | null = null;

  const channel = supabase.channel(spec.topic, {
    config: { presence: { key: local.playerId }, broadcast: { self: false, ack: false } },
  });

  const track = () => {
    if (subscribed && joinedAt !== null) void channel.track({ ...local, joinedAt });
  };
  const stopWaiting = () => {
    if (waitTimer !== null) clearTimeout(waitTimer);
    waitTimer = null;
  };

  /** 첫 입장: 기존 접속자보다 뒤로 입장 시각을 정한 뒤 track */
  const admit = (members: PresenceMeta[]) => {
    stopWaiting();
    joinedAt = arrivalStamp(now(), members.filter((m) => m.playerId !== local.playerId));
    track();
    // 만든 방이 아니면 입장이 정해진 지금에서야 연결됐다고 알린다(없는 방이면 끝까지 connecting)
    if (!allowCreate) status.emit("connected");
  };

  const consider = (members: PresenceMeta[], timedOut: boolean) => {
    if (joinedAt !== null || !subscribed || closed) return;
    const decision = decideAdmission({ allowCreate, othersPresent: hasOtherMembers(members, local.playerId), timedOut });
    if (decision === "admit") admit(members);
    else if (decision === "not-found") {
      status.emit("not-found");
      void close();
    }
  };

  channel
    .on("presence", { event: "sync" }, () => {
      const members = presenceMembers(channel.presenceState());
      consider(members, false);
      presence.emit(members);
    })
    .on("broadcast", { event: spec.event }, ({ payload }) => {
      const event = spec.parse(payload);
      if (event) events.emit(event);
    })
    .subscribe((s) => {
      if (closed) return;
      if (s === "SUBSCRIBED") {
        subscribed = true;
        if (joinedAt !== null) {
          status.emit("connected");
          track(); // 재연결: 같은 입장 시각으로 다시 등록
          return;
        }
        if (allowCreate) status.emit("connected");
        stopWaiting();
        waitTimer = setTimeout(() => consider(presenceMembers(channel.presenceState()), true), waitMs);
        // 만든 방이 아니면 이미 받은 presence 에 다른 사람이 있을 때 바로 입장한다(없으면 계속 기다림)
        if (!allowCreate) consider(presenceMembers(channel.presenceState()), false);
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
  // 탭을 닫으면 바로 나간다(유령 참가자 방지). 뒤로 가기 캐시로 돌아오면 visibilitychange 로 다시 알린다
  const onPageHide = () => {
    if (subscribed && joinedAt !== null) void channel.untrack().catch(() => {});
  };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
  addWindowListener("pagehide", onPageHide);

  async function close() {
    if (closed) return;
    closed = true;
    stopWaiting();
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
    removeWindowListener("pagehide", onPageHide);
    presence.clear();
    events.clear();
    status.clear();
    try {
      await channel.untrack();
    } catch {
      // 이미 끊긴 경우 무시
    }
    await supabase.removeChannel(channel);
  }

  return {
    updatePresence(next) {
      local = next;
      track();
    },
    onPresence: presence.on,
    onEvent: events.on,
    onStatus: status.on,
    send(event) {
      if (!subscribed || closed) return;
      void channel.send({ type: "broadcast", event: spec.event, payload: event });
    },
    leave: close,
  };
};

// ---------------------------------------------------------------------------
// 데모(BroadcastChannel)

export interface DemoChannelOptions extends JoinOptions {
  heartbeatMs?: number;
  /** 이 시간 동안 heartbeat 가 없으면 이탈 */
  timeoutMs?: number;
  /** 입장 후 기존 접속자의 응답을 기다리는 시간(이 뒤에 입장 시각을 정한다) */
  settleMs?: number;
  /** (allowCreate=false) 다른 접속자를 기다리는 시간. 지나면 없는 방 */
  notFoundMs?: number;
  now?: () => number;
}

type Wire =
  | { kind: "hello"; meta: unknown }
  | { kind: "presence"; meta: unknown }
  | { kind: "bye"; playerId: unknown }
  | { kind: "event"; event?: unknown; payload: unknown };

const isWire = (v: unknown): v is Wire => typeof v === "object" && v !== null && "kind" in v;

export const createDemoPresenceChannel = <E>(spec: ChannelSpec<E>, initial: LocalPresence, options: DemoChannelOptions = {}): PresenceChannel<E> => {
  const heartbeatMs = options.heartbeatMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 3000;
  const settleMs = options.settleMs ?? 150;
  const notFoundMs = options.notFoundMs ?? DEMO_NOT_FOUND_MS;
  const allowCreate = options.allowCreate ?? true;
  const now = options.now ?? (() => Date.now());
  const channel = new BroadcastChannel(spec.topic);
  const presence = createEmitter<PresenceMeta[]>();
  const events = createEmitter<E>();
  const status = createEmitter<ChannelStatus>();
  let local = initial;
  let joinedAt: number | null = null; // 정해지기 전엔 아직 입장 전(다른 탭에 나를 알리지 않는다)
  let others = new Map<string, { meta: PresenceMeta; lastSeen: number }>();
  let settled = false; // 기존 접속자의 응답을 모으는 시간이 지났는지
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

  const admit = () => {
    clearTimeout(settleTimer);
    clearTimeout(notFoundTimer);
    joinedAt = arrivalStamp(now(), [...others.values()].map((v) => v.meta));
    post({ kind: "hello", meta: myMeta() });
    status.emit("connected");
    emitPresence();
  };

  const consider = (timedOut: boolean) => {
    if (joinedAt !== null || !settled || closed) return;
    const decision = decideAdmission({ allowCreate, othersPresent: others.size > 0, timedOut });
    if (decision === "admit") admit();
    else if (decision === "not-found") {
      status.emit("not-found");
      shutdown();
      clearEmitters();
    }
  };

  channel.onmessage = (e: MessageEvent<unknown>) => {
    const msg = e.data;
    if (!isWire(msg) || closed) return;
    if (msg.kind === "hello") {
      announce(); // 새로 온 사람에게 내 상태를 바로 알려 준다
      note(msg.meta);
      emitPresence();
      consider(false);
    } else if (msg.kind === "presence") {
      if (note(msg.meta)) emitPresence();
      consider(false);
    } else if (msg.kind === "bye") {
      if (typeof msg.playerId === "string" && others.delete(msg.playerId)) emitPresence();
    } else if (msg.kind === "event" && (msg.event === undefined || msg.event === spec.event)) {
      const event = spec.parse(msg.payload);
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
  addWindowListener("pagehide", onPageHide);

  // 1) 입장 알림 → 2) 기존 접속자 응답을 잠깐 모은 뒤 그들보다 뒤로 입장 시각을 정한다
  post({ kind: "hello", meta: null });
  const settleTimer = setTimeout(() => {
    settled = true;
    consider(false);
  }, settleMs);
  const notFoundTimer = setTimeout(
    () => {
      settled = true;
      consider(true);
    },
    allowCreate ? settleMs : Math.max(settleMs, notFoundMs),
  );

  function shutdown() {
    closed = true;
    clearInterval(heartbeat);
    clearTimeout(settleTimer);
    clearTimeout(notFoundTimer);
    removeWindowListener("pagehide", onPageHide);
    channel.close();
  }
  function clearEmitters() {
    presence.clear();
    events.clear();
    status.clear();
  }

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
      post({ kind: "event", event: spec.event, payload: event });
    },
    async leave() {
      if (closed) return;
      post({ kind: "bye", playerId: local.playerId });
      shutdown();
      status.emit("closed");
      clearEmitters();
    },
  };
};
