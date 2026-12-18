import type { DuelEvent, PresenceMeta } from "@/lib/duel/protocol";
import type { LobbyEntry } from "@/lib/lobby/listing";

export type RealtimeMode = "supabase" | "demo";
export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "closed";

/** 내가 알리는 presence. 입장 시각(joinedAt)은 어댑터가 다른 접속자를 보고 정한다(arrivalStamp) */
export type LocalPresence = Omit<PresenceMeta, "joinedAt">;

/** 한 방(채널)에 들어간 연결. 컴포넌트는 이 인터페이스만 쓴다 */
export interface RealtimeRoom {
  /** 내 presence 갱신(준비 상태·라운드 등) */
  updatePresence: (me: LocalPresence) => void;
  /** 접속자 목록이 바뀔 때마다(나 포함) */
  onPresence: (listener: (members: PresenceMeta[]) => void) => () => void;
  /** 다른 사람이 보낸 이벤트(내가 보낸 것은 오지 않음) */
  onEvent: (listener: (event: DuelEvent) => void) => () => void;
  onStatus: (listener: (status: ConnectionStatus) => void) => () => void;
  send: (event: DuelEvent) => void;
  leave: () => Promise<void>;
}

/** 로비(공개 방 목록) 연결. 방을 만든 사람은 advertise 로 자기 방을 알리고, 누구나 목록을 받는다 */
export interface LobbyChannel {
  /** 내 방 알리기(null 이면 내리기). 연결 전에 부르면 연결된 뒤 알린다 */
  advertise: (entry: LobbyEntry | null) => void;
  /** 방 목록이 바뀔 때마다(검증·정리·정렬된 값, 내 방 포함) */
  onEntries: (listener: (entries: LobbyEntry[]) => void) => () => void;
  leave: () => Promise<void>;
}

export interface RealtimeAdapter {
  mode: RealtimeMode;
  join: (roomCode: string, me: LocalPresence) => RealtimeRoom;
  lobby: () => LobbyChannel;
}
