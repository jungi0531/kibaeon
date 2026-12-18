import { describe, expect, it } from "vitest";
import { createTubeGame, type TubeGame, type TubePlayer } from "./engine";
import { tubeTitles } from "./titles";

const START = 1_000;
const base = (n: number): TubeGame =>
  createTubeGame({
    game: 1,
    hostId: "a",
    startAt: START,
    roster: ["a", "b", "c", "d"].slice(0, n).map((id) => ({ playerId: id, nickname: id, character: "mieum" as const })),
    rng: () => 0.5,
  });
const set = (g: TubeGame, id: string, next: Partial<TubePlayer>): TubeGame => ({
  ...g,
  players: g.players.map((p) => (p.playerId === id ? { ...p, ...next } : p)),
});

describe("결과 한 줄 타이틀", () => {
  it("구조 승리 → '구조 성공', 최후 생존 → '끝까지 버팀'", () => {
    expect(tubeTitles({ ...base(2), winnerId: "a", endReason: "rescue", endedAt: 2 }).get("a")).toBe("구조 성공");
    expect(tubeTitles({ ...base(2), winnerId: "b", endReason: "survival", endedAt: 2 }).get("b")).toBe("끝까지 버팀");
    expect(tubeTitles({ ...base(2), winnerId: "b", endReason: "timeout", endedAt: 2 }).get("b")).toBe("끝까지 버팀");
  });

  it("마지막으로 공격해 탈락시킨 사람 → '마지막 일격'(승자가 아니면)", () => {
    let g = base(3);
    g = { ...g, winnerId: "c", endReason: "survival", endedAt: 9, lastBlow: { by: "b", target: "a" } };
    expect(tubeTitles(g).get("b")).toBe("마지막 일격");
  });

  it("공격 수가 혼자 가장 많으면 '최다 공격', 회복 수가 혼자 가장 많으면 '회복 장인'", () => {
    let g = base(4);
    g = set(g, "b", { attacks: 3 });
    g = set(g, "c", { attacks: 1, heals: 4 });
    g = { ...g, winnerId: "a", endReason: "rescue", endedAt: 9 };
    const titles = tubeTitles(g);
    expect(titles.get("b")).toBe("최다 공격");
    expect(titles.get("c")).toBe("회복 장인");
    expect(titles.has("d")).toBe(false);
  });

  it("공동 1위거나 0번이면 주지 않는다", () => {
    let g = base(3);
    g = set(g, "b", { attacks: 2 });
    g = set(g, "c", { attacks: 2 });
    g = { ...g, winnerId: "a", endReason: "rescue", endedAt: 9 };
    const titles = tubeTitles(g);
    expect(titles.has("b")).toBe(false);
    expect(titles.has("c")).toBe(false);
  });

  it("한 사람은 타이틀 하나(우선순위: 승리 > 마지막 일격 > 최다 공격 > 회복 장인)", () => {
    let g = base(2);
    g = set(g, "a", { attacks: 5, heals: 5 });
    g = { ...g, winnerId: "a", endReason: "survival", endedAt: 9, lastBlow: { by: "a", target: "b" } };
    const titles = tubeTitles(g);
    expect(titles.get("a")).toBe("끝까지 버팀");
    expect(titles.size).toBe(1);
  });

  it("모두 가라앉으면(승자 없음) 승리 타이틀이 없다", () => {
    const titles = tubeTitles({ ...base(2), winnerId: null, endReason: "wipeout", endedAt: 9 });
    expect([...titles.values()]).not.toContain("끝까지 버팀");
    expect([...titles.values()]).not.toContain("구조 성공");
  });
});
