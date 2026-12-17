import { describe, expect, it } from "vitest";
import type { RecordEntry } from "@/lib/records/stats";
import { lobbyDisplayName, lobbyStatItems } from "./profile";

const entry = (over: Partial<RecordEntry>): RecordEntry => ({
  id: Math.random().toString(36),
  createdAt: "2026-12-17T00:00:00Z",
  mode: "duel",
  wpm: 300,
  accuracy: 90,
  timeMs: 10_000,
  finished: true,
  outcome: "win",
  byForfeit: false,
  ...over,
});

describe("lobbyStatItems (로비 캐릭터 카드의 작은 기록)", () => {
  it("기록이 없으면(게스트·불러오는 중) 모두 —", () => {
    expect(lobbyStatItems(null)).toEqual([
      { label: "최고 타수", value: "—" },
      { label: "정확도", value: "—" },
      { label: "전적", value: "—" },
      { label: "기록", value: "—" },
    ]);
  });

  it("/me 와 같은 집계로 값을 만든다", () => {
    const records = [
      entry({ wpm: 412, accuracy: 97, outcome: "win" }),
      entry({ wpm: 350, accuracy: 93, outcome: "lose" }),
      entry({ mode: "practice", outcome: null, wpm: 380, accuracy: 95 }),
      entry({ outcome: "draw", wpm: 300, accuracy: 91 }),
    ];
    expect(lobbyStatItems(records)).toEqual([
      { label: "최고 타수", value: "412", unit: "타/분" },
      { label: "정확도", value: "94", unit: "%" },
      { label: "전적", value: "1승 1패", unit: "1무" },
      { label: "기록", value: "4", unit: "판" },
    ]);
  });

  it("로그인했지만 기록이 0개면 타수·정확도는 —, 전적·기록은 0", () => {
    expect(lobbyStatItems([])).toEqual([
      { label: "최고 타수", value: "—" },
      { label: "정확도", value: "—" },
      { label: "전적", value: "0승 0패" },
      { label: "기록", value: "0", unit: "판" },
    ]);
  });
});

describe("lobbyDisplayName", () => {
  it("로그인 닉네임 > 게스트 닉네임 > 손님", () => {
    expect(lobbyDisplayName({ nickname: "구글이" }, { nickname: "게스트" })).toBe("구글이");
    expect(lobbyDisplayName(null, { nickname: "게스트" })).toBe("게스트");
    expect(lobbyDisplayName(null, null)).toBe("손님");
    expect(lobbyDisplayName(null, undefined)).toBe("손님");
  });

  it("로그인했는데 닉네임을 안 정했으면 게스트 닉네임·실명 대신 '닉네임 없음'", () => {
    expect(lobbyDisplayName({ nickname: null }, { nickname: "게스트" })).toBe("닉네임 없음");
    expect(lobbyDisplayName({ nickname: null }, null)).toBe("닉네임 없음");
  });
});
