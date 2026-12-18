import { describe, expect, it } from "vitest";
import { createBatteryGame, type BatteryGame, type BatteryPlayer } from "./engine";
import { batteryTitles } from "./titles";

const ids = ["aaaa-0001", "bbbb-0002", "cccc-0003", "dddd-0004"];
const [A, B, C, D] = ids;
const base = (): BatteryGame =>
  createBatteryGame({
    game: 1,
    hostId: A,
    startAt: 0,
    roster: ids.map((playerId, i) => ({ playerId, nickname: `p${i}`, character: "mieum" as const })),
    rng: () => 0,
  });
const set = (g: BatteryGame, id: string, f: Partial<BatteryPlayer>): BatteryGame => ({
  ...g,
  players: g.players.map((p) => (p.playerId === id ? { ...p, ...f } : p)),
});
const out = { battery: 0, eliminatedAt: 10, attackWord: null };

describe("결과 타이틀", () => {
  it("완충 승리 → 완충 1등, 최다 공격 → 배터리 사냥꾼, 최다 줍기 → 번개 손, 방전·나갔어요", () => {
    let g = base();
    g = set(g, A, { battery: 10, pickups: 9 });
    g = set(g, B, { ...out, attacks: 4 });
    g = set(g, C, { ...out, pickups: 1 });
    g = set(g, D, { ...out, left: true, attacks: 9 });
    g = { ...g, winnerId: A, endReason: "full", endedAt: 20 };
    const t = batteryTitles(g);
    expect(t.get(A)).toBe("완충 1등");
    expect(t.get(B)).toBe("배터리 사냥꾼"); // 나간 사람은 상을 받지 않는다
    expect(t.get(C)).toBe("방전");
    expect(t.get(D)).toBe("나갔어요");
  });
  it("최후 1인 승리 → 최후의 1인, 시간 제한 승자·생존자 → 끝까지 버팀", () => {
    let g = set(base(), C, out);
    g = set(g, D, out);
    expect(batteryTitles({ ...g, winnerId: A, endReason: "survival" }).get(A)).toBe("최후의 1인");
    const t = batteryTitles({ ...g, winnerId: A, endReason: "timeout" });
    expect(t.get(A)).toBe("끝까지 버팀");
    expect(t.get(B)).toBe("끝까지 버팀");
  });
  it("줍기 단독 1위는 번개 손, 공동 1위·0회는 상 없음", () => {
    let g = set(base(), B, { pickups: 3 });
    g = set(g, C, { ...out, attacks: 2 });
    g = set(g, D, { ...out, attacks: 2 });
    g = { ...g, winnerId: A, endReason: "timeout" };
    const t = batteryTitles(g);
    expect(t.get(B)).toBe("번개 손");
    expect(t.get(C)).toBe("방전");
    expect(t.get(D)).toBe("방전");
  });
  it("모든 사람이 정확히 하나씩 받는다", () => {
    const g = { ...base(), winnerId: A, endReason: "timeout" as const };
    expect(batteryTitles(g).size).toBe(4);
  });
});
