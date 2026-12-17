/** 로비 단축키: 키캡 각인(N·J·P)과 같은 키. 물리 키 위치(KeyboardEvent.code)로 판단한다 */
export const LOBBY_ACTIONS = ["create", "code", "practice"] as const;
export type LobbyAction = (typeof LOBBY_ACTIONS)[number];

export const LOBBY_SHORTCUTS: Record<LobbyAction, { code: string; legend: string }> = {
  create: { code: "KeyN", legend: "N" },
  code: { code: "KeyJ", legend: "J" },
  practice: { code: "KeyP", legend: "P" },
};

export interface ShortcutInput {
  code: string;
  /** 입력창 등에 포커스가 있는지 */
  editable: boolean;
  /** IME 조합 중(isComposing / keyCode 229) */
  composing: boolean;
  /** Ctrl·Alt·Meta 를 같이 눌렀는지 */
  modifier: boolean;
  repeat: boolean;
}

export const lobbyShortcut = ({ code, editable, composing, modifier, repeat }: ShortcutInput): LobbyAction | null => {
  if (editable || composing || modifier || repeat) return null;
  return LOBBY_ACTIONS.find((action) => LOBBY_SHORTCUTS[action].code === code) ?? null;
};
