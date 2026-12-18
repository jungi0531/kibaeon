/**
 * 결과 화면의 짧은 한 줄 타이틀(순수). 모든 참가자가 정확히 하나씩, 우선순위 순서대로 받는다.
 * 나갔어요 > 승리(완충 1등·최후의 1인·끝까지 버팀) > 배터리 사냥꾼(최다 공격) > 번개 손(최다 줍기) > 끝까지 버팀(생존) > 방전.
 * 사냥꾼·번개 손은 나가지 않은 사람 중 단독 1위(1회 이상)만.
 */
import { isAlive, type BatteryGame, type BatteryPlayer, type EndReason } from "./engine";

const WIN_TITLE: Record<EndReason, string> = {
  full: "완충 1등",
  survival: "최후의 1인",
  timeout: "끝까지 버팀",
  wipeout: "끝까지 버팀",
};

const soleTop = (players: readonly BatteryPlayer[], value: (p: BatteryPlayer) => number): string | null => {
  const best = Math.max(0, ...players.map(value));
  if (best <= 0) return null;
  const top = players.filter((p) => value(p) === best);
  return top.length === 1 ? top[0].playerId : null;
};

export const batteryTitles = (g: BatteryGame): Map<string, string> => {
  const titles = new Map<string, string>();
  const give = (playerId: string | null | undefined, title: string) => {
    if (playerId && !titles.has(playerId)) titles.set(playerId, title);
  };
  for (const p of g.players) if (p.left) give(p.playerId, "나갔어요");
  if (g.winnerId && g.endReason) give(g.winnerId, WIN_TITLE[g.endReason]);
  const stayed = g.players.filter((p) => !p.left);
  give(soleTop(stayed, (p) => p.attacks), "배터리 사냥꾼");
  give(soleTop(stayed, (p) => p.pickups), "번개 손");
  for (const p of g.players) give(p.playerId, isAlive(p) ? "끝까지 버팀" : "방전");
  return titles;
};
