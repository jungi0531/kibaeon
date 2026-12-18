/**
 * "내가 방 만들기로 만든 방" 표시(순수 함수). 이 표시가 있는 방만 빈 방에 처음 들어가 방을 열 수 있다(allowCreate).
 * 모드마다 따로 둔다: 대결로 만든 코드를 배터리 주소로 열면 만든 방이 아니다.
 */
import { isValidRoomCode, normalizeRoomCode } from "@/lib/duel/room-code";

export const ROOM_MODES = ["duel", "battery", "quiz"] as const;
export type RoomMode = (typeof ROOM_MODES)[number];

export const isRoomMode = (v: unknown): v is RoomMode => typeof v === "string" && (ROOM_MODES as readonly string[]).includes(v);

const KEY_PREFIX = "kibaeon:created-room";

/** 저장 키. 모드나 방 코드가 이상하면 null(저장·조회하지 않는다) */
export const createdRoomKey = (mode: unknown, code: string): string | null => {
  const normalized = normalizeRoomCode(code);
  if (!isRoomMode(mode) || !isValidRoomCode(normalized)) return null;
  return `${KEY_PREFIX}:${mode}:${normalized}`;
};

export const CREATED_FLAG = "1";

export const isCreatedFlag = (raw: string | null): boolean => raw === CREATED_FLAG;
