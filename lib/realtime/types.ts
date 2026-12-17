import type { DuelEvent, PresenceMeta } from "@/lib/duel/protocol";

export type RealtimeMode = "supabase" | "demo";
export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "closed";

/** 한 방(채널)에 들어간 연결. 컴포넌트는 이 인터페이스만 쓴다 */
export interface RealtimeRoom {
  /** 내 presence 갱신(준비 상태·라운드 등) */
  updatePresence: (meta: PresenceMeta) => void;
  /** 접속자 목록이 바뀔 때마다(나 포함) */
  onPresence: (listener: (members: PresenceMeta[]) => void) => () => void;
  /** 다른 사람이 보낸 이벤트(내가 보낸 것은 오지 않음) */
  onEvent: (listener: (event: DuelEvent) => void) => () => void;
  onStatus: (listener: (status: ConnectionStatus) => void) => () => void;
  send: (event: DuelEvent) => void;
  leave: () => Promise<void>;
}

export interface RealtimeAdapter {
  mode: RealtimeMode;
  join: (roomCode: string, me: PresenceMeta) => RealtimeRoom;
}
