/** "로비에 공개" 여부를 방 만든 사람의 sessionStorage 에 둔다(초대 링크에는 넣지 않는다) */
import { lobbyPublicKey, parsePublicFlag, serializePublicFlag } from "./public-flag";

export const rememberLobbyPublic = (code: string, open: boolean): void => {
  try {
    window.sessionStorage.setItem(lobbyPublicKey(code), serializePublicFlag(open));
  } catch {
    // 저장 불가: 로비에 알리지 않는다
  }
};

export const isLobbyPublic = (code: string): boolean => {
  try {
    return parsePublicFlag(window.sessionStorage.getItem(lobbyPublicKey(code)));
  } catch {
    return false;
  }
};
