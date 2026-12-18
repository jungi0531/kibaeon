/**
 * 결과 화면의 짧은 한 줄 타이틀(순수). 한 사람에게 하나만, 우선순위 순서대로 준다.
 * 승리(구조 성공·끝까지 버팀) > 마지막 일격 > 최다 공격 > 회복 장인. 공동 1위·0회는 주지 않는다.
 */
import type { TubeGame, TubePlayer } from "./engine";

const soleTop = (players: readonly TubePlayer[], value: (p: TubePlayer) => number): string | null => {
  const best = Math.max(0, ...players.map(value));
  if (best <= 0) return null;
  const top = players.filter((p) => value(p) === best);
  return top.length === 1 ? top[0].playerId : null;
};

export const tubeTitles = (g: TubeGame): Map<string, string> => {
  const titles = new Map<string, string>();
  const give = (playerId: string | null | undefined, title: string) => {
    if (playerId && !titles.has(playerId) && g.players.some((p) => p.playerId === playerId)) titles.set(playerId, title);
  };
  if (g.winnerId) give(g.winnerId, g.endReason === "rescue" ? "구조 성공" : "끝까지 버팀");
  give(g.lastBlow?.by, "마지막 일격");
  give(soleTop(g.players, (p) => p.attacks), "최다 공격");
  give(soleTop(g.players, (p) => p.heals), "회복 장인");
  return titles;
};
