/** 튜브 대전 화면 계산(순수). 컴포넌트는 이 값으로 그리기만 한다 */
import type { CharacterState } from "@/lib/character/pose";
import type { CharacterId } from "@/lib/characters";
import { disambiguateNicknames } from "@/lib/duel/nicknames";
import { MIN_PLAYERS, WIN_TUBES, isAlive, rankPlayers, type TubeGame, type TubePlayer } from "./engine";
import { tubeTitles } from "./titles";

/** playerId → 화면 이름(같은 닉네임은 입장 순으로 "(2)") */
export const tubeNames = (g: TubeGame): Map<string, string> =>
  disambiguateNicknames(g.players.map((p) => ({ playerId: p.playerId, nickname: p.nickname, joinedAt: p.order })));

/** 물 위에 떠 있는 높이 0~1(칸이 많을수록 높게) */
export const floatLevel = (tubes: number): number => Math.min(1, Math.max(0, tubes / WIN_TUBES));

/** 나를 뺀 참가자(입장 순) */
export const opponentsOf = (g: TubeGame, meId: string): TubePlayer[] =>
  g.players.filter((p) => p.playerId !== meId).sort((a, b) => a.order - b.order);

/** 시작까지 남은 초(올림) */
export const startCountdownSeconds = (g: TubeGame, hostNow: number): number => Math.max(0, Math.ceil((g.startAt - hostNow) / 1000));

export interface TubeChanges {
  hit: string[];
  sunk: string[];
  healed: string[];
}

/** 같은 판에서 이전 상태 → 다음 상태로 바뀐 것(흔들림·풍덩·효과음용) */
export const tubeChanges = (prev: TubeGame | null, next: TubeGame): TubeChanges => {
  const out: TubeChanges = { hit: [], sunk: [], healed: [] };
  if (!prev || prev.game !== next.game) return out;
  for (const p of next.players) {
    const before = prev.players.find((q) => q.playerId === p.playerId);
    if (!before) continue;
    if (isAlive(before) && !isAlive(p)) out.sunk.push(p.playerId);
    else if (p.tubes < before.tubes) out.hit.push(p.playerId);
    else if (p.tubes > before.tubes) out.healed.push(p.playerId);
  }
  return out;
};

export interface ResultRow {
  rank: number;
  playerId: string;
  name: string;
  character: CharacterId;
  tubes: number;
  alive: boolean;
  /** 경기 중 나가서 탈락 */
  left: boolean;
  title: string | null;
  isMe: boolean;
}

export const resultRows = (g: TubeGame, meId: string): ResultRow[] => {
  const names = tubeNames(g);
  const titles = tubeTitles(g);
  return rankPlayers(g).map((p, i) => ({
    rank: i + 1,
    playerId: p.playerId,
    name: names.get(p.playerId) ?? p.nickname,
    character: p.character,
    tubes: p.tubes,
    alive: isAlive(p),
    left: p.left,
    title: titles.get(p.playerId) ?? null,
    isMe: p.playerId === meId,
  }));
};

/** 키캡 캐릭터 자세 */
export const tubeCharacterState = ({ alive, winner, hit }: { alive: boolean; winner: boolean; hit: boolean }): CharacterState => {
  if (!alive) return "lose";
  if (winner) return "win";
  return hit ? "hit" : "idle";
};

export const tubeInviteUrl = (origin: string, code: string): string => `${origin.replace(/\/+$/, "")}/tube/${code}`;

/** 결과 화면 제목 한 줄 */
export const resultHeadline = (g: TubeGame, meId: string): string => {
  if (!g.winnerId) return "모두 풍덩! 가라앉았어요";
  const rescued = g.endReason === "rescue";
  if (g.winnerId === meId) return rescued ? "구조 성공! 1등이에요" : "끝까지 버텼어요! 1등이에요";
  const name = tubeNames(g).get(g.winnerId) ?? "";
  return rescued ? `${name}님이 구조됐어요` : `${name}님이 끝까지 버텼어요`;
};

/** 결과 화면의 "바로 다시 하기" 안내 */
export const rematchHint = ({ isHost, canStart, asked }: { isHost: boolean; canStart: boolean; asked: boolean }): string => {
  if (isHost) return canStart ? "" : "함께할 친구가 한 명 더 있어야 해요";
  return asked ? "방장에게 알렸어요. 곧 새 판이 시작돼요" : "누르면 방장에게 다시 하자고 알려요";
};

/** 대기실 안내 */
export const waitingHint = ({ seated, isHost }: { seated: number; isHost: boolean }): string => {
  if (seated < MIN_PLAYERS) return "친구가 한 명 이상 들어오면 시작할 수 있어요";
  return isHost ? "다 모였으면 시작을 눌러요" : "방장이 시작하면 바로 시작해요";
};
