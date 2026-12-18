/** 배터리 쟁탈전 화면 계산(순수). 컴포넌트는 이 값으로 그리기만 한다 */
import type { CharacterState } from "@/lib/character/pose";
import type { CharacterId } from "@/lib/characters";
import { disambiguateNicknames } from "@/lib/duel/nicknames";
import { isHangulSyllable, SYLLABLE_BASE, JONG } from "@/lib/hangul";
import { MIN_PLAYERS, isAlive, rankPlayers, type BatteryGame, type BatteryPlayer, type LastAction } from "./engine";
import type { LateNotice } from "./room";
import { batteryTitles } from "./titles";

/** playerId → 화면 이름(같은 닉네임은 입장 순으로 "(2)") */
export const batteryNames = (g: BatteryGame): Map<string, string> =>
  disambiguateNicknames(g.players.map((p) => ({ playerId: p.playerId, nickname: p.nickname, joinedAt: p.order })));

/** 숫자를 읽었을 때 받침이 있는지(영·일·삼·육·칠·팔) */
const DIGIT_HAS_FINAL: Record<string, boolean> = { "0": true, "1": true, "2": false, "3": true, "4": false, "5": false, "6": true, "7": true, "8": true, "9": false };

/** 이름 뒤 주격 조사(이/가). 괄호 등 기호는 건너뛰고 마지막 한글·숫자를 본다. 그 밖(영문 등)은 "가" */
export const subjectParticle = (name: string): "이" | "가" => {
  const chars = Array.from(name).filter((ch) => /[\p{L}\p{N}]/u.test(ch));
  const last = chars.at(-1);
  if (!last) return "가";
  if (isHangulSyllable(last)) return (last.codePointAt(0)! - SYLLABLE_BASE) % JONG.length === 0 ? "가" : "이";
  if (last in DIGIT_HAS_FINAL) return DIGIT_HAS_FINAL[last] ? "이" : "가";
  return "가";
};

/** "철수가 채갔어요!" / "한 발 늦었어요!" */
export const lateMessage = (late: LateNotice, names: ReadonlyMap<string, string>): string => {
  const name = late.kind === "stolen" && late.byId ? names.get(late.byId) : undefined;
  return name ? `${name}${subjectParticle(name)} 채갔어요!` : "한 발 늦었어요!";
};

export type PowerLevel = "ok" | "low" | "drained";

/** 0칸 방전, 1~2칸 저전력 */
export const powerLevel = (battery: number): PowerLevel => (battery <= 0 ? "drained" : battery <= 2 ? "low" : "ok");

/** 키캡 캐릭터 자세 */
export const batteryCharacterState = ({ battery, winner, hit }: { battery: number; winner: boolean; hit: boolean }): CharacterState => {
  if (battery <= 0) return "lose";
  if (winner) return "win";
  return hit ? "hit" : "idle";
};

/** 나를 뺀 참가자(입장 순) */
export const opponentsOf = (g: BatteryGame, meId: string): BatteryPlayer[] =>
  g.players.filter((p) => p.playerId !== meId).sort((a, b) => a.order - b.order);

/** 시작까지 남은 초(올림) */
export const startCountdownSeconds = (g: BatteryGame, hostNow: number): number => Math.max(0, Math.ceil((g.startAt - hostNow) / 1000));

export interface BatteryChanges {
  /** playerId → 칸 변화량(바뀐 사람만) */
  deltas: Record<string, number>;
  /** 이번에 방전된 사람 */
  drained: string[];
}

/** 같은 판에서 이전 상태 → 다음 상태로 바뀐 것(플로팅 숫자·효과음용) */
export const batteryChanges = (prev: BatteryGame | null, next: BatteryGame): BatteryChanges => {
  const out: BatteryChanges = { deltas: {}, drained: [] };
  if (!prev || prev.game !== next.game) return out;
  for (const p of next.players) {
    const before = prev.players.find((q) => q.playerId === p.playerId);
    if (!before) continue;
    if (p.battery !== before.battery) out.deltas[p.playerId] = p.battery - before.battery;
    if (isAlive(before) && !isAlive(p)) out.drained.push(p.playerId);
  }
  return out;
};

/** 같은 판에서 새로 일어난 행동(줍기 날아가기·피격 흔들림을 모두가 같게 재생). 처음 받은 상태·다른 판이면 null */
export const actionFx = (prev: BatteryGame | null, next: BatteryGame): LastAction | null => {
  if (!prev || prev.game !== next.game || !next.lastAction) return null;
  return next.lastAction.id === prev.lastAction?.id ? null : next.lastAction;
};

export interface ResultRow {
  rank: number;
  playerId: string;
  name: string;
  character: CharacterId;
  battery: number;
  /** battery: 살아 있음(칸 수), drained: 방전, left: 나갔어요 */
  status: "battery" | "drained" | "left";
  title: string;
  isMe: boolean;
  winner: boolean;
}

export const resultRows = (g: BatteryGame, meId: string): ResultRow[] => {
  const names = batteryNames(g);
  const titles = batteryTitles(g);
  return rankPlayers(g).map((p, i) => ({
    rank: i + 1,
    playerId: p.playerId,
    name: names.get(p.playerId) ?? p.nickname,
    character: p.character,
    battery: p.battery,
    status: p.left ? "left" : isAlive(p) ? "battery" : "drained",
    title: titles.get(p.playerId) ?? "",
    isMe: p.playerId === meId,
    winner: p.playerId === g.winnerId,
  }));
};

export const batteryInviteUrl = (origin: string, code: string): string => `${origin.replace(/\/+$/, "")}/battery/${code}`;

/** 결과 화면 제목 한 줄 */
export const resultHeadline = (g: BatteryGame, meId: string): string => {
  if (!g.winnerId) return "모두 방전됐어요";
  if (g.winnerId === meId) {
    if (g.endReason === "full") return "완충! 1등이에요";
    if (g.endReason === "survival") return "최후의 1인! 1등이에요";
    return "끝까지 버텼어요! 1등이에요";
  }
  const name = batteryNames(g).get(g.winnerId) ?? "";
  if (g.endReason === "full") return `${name}님이 먼저 완충했어요`;
  if (g.endReason === "survival") return `${name}님이 최후의 1인이에요`;
  return `${name}님이 끝까지 버텼어요`;
};

/** 결과 화면의 "바로 다시 하기" 안내 */
export const rematchHint = ({ isHost, canStart, asked }: { isHost: boolean; canStart: boolean; asked: boolean }): string => {
  if (isHost) return canStart ? "" : "함께할 친구가 한 명 더 있어야 해요";
  return asked ? "방장에게 알렸어요. 곧 새 판이 시작돼요" : "누르면 바로 새 판을 시작해요";
};

/** 대기실 안내 */
export const waitingHint = ({ seated, isHost }: { seated: number; isHost: boolean }): string => {
  if (seated < MIN_PLAYERS) return "친구가 한 명 이상 들어오면 시작할 수 있어요";
  return isHost ? "다 모였으면 시작을 눌러요" : "방장이 시작하면 바로 시작해요";
};
