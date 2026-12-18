/**
 * 한 방 안에서 같은 닉네임 구분하기 (표시용, 순수).
 * 게스트끼리, 또는 게스트와 로그인 사용자가 같은 이름일 수 있다. 저장값·presence 는 바꾸지 않는다.
 * 들어온 순서(joinedAt, 같으면 playerId — lib/duel/machine.ts 의 sortMembers 와 같다)로
 * 먼저 온 사람은 이름 그대로, 나중 사람은 "철수(2)", "철수(3)". 누가 보든 같은 결과다.
 */
export interface NamedPlayer {
  playerId: string;
  nickname: string;
  joinedAt: number;
}

/** 같은 이름인지 비교하는 키: 앞뒤 공백 제거, 연속 공백 하나로, 소문자 */
export const nicknameKey = (nickname: string): string => nickname.trim().replace(/\s+/g, " ").toLowerCase();

const byJoinOrder = (a: NamedPlayer, b: NamedPlayer): number =>
  a.joinedAt - b.joinedAt || (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0);

/** playerId → 화면에 보일 이름. 보이는 이름끼리는 (키 기준으로) 늘 서로 다르다 */
export const disambiguateNicknames = (players: readonly NamedPlayer[]): Map<string, string> => {
  const names = new Map<string, string>();
  const used = new Set<string>();
  for (const p of [...players].sort(byJoinOrder)) {
    if (names.has(p.playerId)) continue;
    let label = p.nickname;
    for (let n = 2; used.has(nicknameKey(label)); n++) label = `${p.nickname}(${n})`;
    used.add(nicknameKey(label));
    names.set(p.playerId, label);
  }
  return names;
};
