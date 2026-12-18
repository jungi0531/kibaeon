import { describe, expect, it } from "vitest";
import {
  DRAIN_TIMES_MS,
  FULL_BATTERY,
  GAME_LIMIT_MS,
  RESPAWN_MS,
  START_BATTERY,
  activity,
  advanceGame,
  applyClaim,
  createBatteryGame,
  drainIntervalAt,
  drainsDue,
  dropLeavers,
  nextDrainInfo,
  RECENT_ACTIONS_MAX,
  initialOf,
  pickFreshWord,
  pickWord,
  rankPlayers,
  screenWords,
  spawnKind,
  tickRespawns,
  type BatteryGame,
  type BatteryPlayer,
  type RosterEntry,
} from "./engine";
import { BATTERY_WORDS, getBatteryWordPool } from "./words";

const roster: RosterEntry[] = [
  { playerId: "aaaa-0001", nickname: "철수", character: "mieum" },
  { playerId: "bbbb-0002", nickname: "영희", character: "ieung" },
  { playerId: "cccc-0003", nickname: "민수", character: "siot" },
];
const [A, B, C] = roster.map((r) => r.playerId);
const START = 100_000;
const zero = () => 0;

const make = (n = 3, rng: () => number = zero): BatteryGame =>
  createBatteryGame({ game: 1, hostId: A, startAt: START, roster: roster.slice(0, n), rng });

const P = (g: BatteryGame, id: string): BatteryPlayer => {
  const p = g.players.find((x) => x.playerId === id);
  if (!p) throw new Error(id);
  return p;
};

const patch = (g: BatteryGame, id: string, f: Partial<BatteryPlayer>): BatteryGame => ({
  ...g,
  players: g.players.map((p) => (p.playerId === id ? { ...p, ...f } : p)),
});

const allScreenWordsDistinct = (g: BatteryGame) => {
  const words = [...g.players.map((p) => p.attackWord), ...g.slots.map((s) => s.word)].filter((w): w is string => w !== null);
  return new Set(words).size === words.length;
};

const floorClaim = (g: BatteryGame, by: string, slotId: 0 | 1) => {
  const slot = g.slots[slotId];
  return { playerId: by, kind: "floor" as const, slotId, spawnId: slot.spawnId, word: slot.word ?? "" };
};
const attackClaim = (g: BatteryGame, by: string, target: string) => ({
  playerId: by,
  kind: "attack" as const,
  targetId: target,
  word: P(g, target).attackWord ?? "",
});

const ok = (r: ReturnType<typeof applyClaim>): BatteryGame => {
  if (!r.ok) throw new Error(`claim failed: ${r.reason}`);
  return r.game;
};

describe("자연 방전 시각(2단계 가속)", () => {
  it("간격: 45초 전 12초, 80초 전 9초, 그 뒤 6초", () => {
    expect(drainIntervalAt(0)).toBe(12_000);
    expect(drainIntervalAt(44_999)).toBe(12_000);
    expect(drainIntervalAt(45_000)).toBe(9_000);
    expect(drainIntervalAt(79_999)).toBe(9_000);
    expect(drainIntervalAt(80_000)).toBe(6_000);
  });

  it("방전 시각표: 직전 방전 때의 단계 간격으로 다음 방전, 120초 전까지만", () => {
    expect(DRAIN_TIMES_MS).toEqual([12, 24, 36, 48, 57, 66, 75, 84, 90, 96, 102, 108, 114].map((s) => s * 1000));
    for (let i = 1; i < DRAIN_TIMES_MS.length; i++) {
      expect(DRAIN_TIMES_MS[i] - DRAIN_TIMES_MS[i - 1]).toBe(drainIntervalAt(DRAIN_TIMES_MS[i - 1]));
    }
    expect(DRAIN_TIMES_MS.every((t) => t < GAME_LIMIT_MS)).toBe(true);
  });

  it("drainsDue: 경계값 포함", () => {
    expect(drainsDue(-5)).toBe(0);
    expect(drainsDue(0)).toBe(0);
    expect(drainsDue(11_999)).toBe(0);
    expect(drainsDue(12_000)).toBe(1);
    expect(drainsDue(48_000)).toBe(4);
    expect(drainsDue(84_000)).toBe(8);
    expect(drainsDue(200_000)).toBe(DRAIN_TIMES_MS.length);
  });

  it("nextDrainInfo: 다음 방전까지, 마지막 방전 뒤는 시간 제한까지", () => {
    expect(nextDrainInfo(0)).toEqual({ kind: "drain", ms: 12_000 });
    expect(nextDrainInfo(12_000)).toEqual({ kind: "drain", ms: 12_000 });
    expect(nextDrainInfo(50_000)).toEqual({ kind: "drain", ms: 7_000 });
    expect(nextDrainInfo(115_000)).toEqual({ kind: "limit", ms: 5_000 });
    expect(nextDrainInfo(130_000)).toEqual({ kind: "limit", ms: 0 });
  });
});

describe("단어 고르기", () => {
  it("쓰는 중인 단어는 건너뛴다", () => {
    const pool = ["가나", "다라", "마바"];
    expect(pickWord(new Set(), zero, pool)).toBe("가나");
    expect(pickWord(new Set(["가나"]), zero, pool)).toBe("다라");
    expect(pickWord(new Set(["마바"]), () => 0.99, pool)).toBe("가나");
  });
  it("남는 단어가 없으면 오류", () => {
    expect(() => pickWord(new Set(["가나"]), zero, ["가나"])).toThrow();
  });
});

describe("급속 배터리 스폰 규칙", () => {
  it("직전 급속 뒤 1~3번째는 일반, 5번째는 반드시 급속", () => {
    for (const sinceFast of [0, 1, 2]) expect(spawnKind({ sinceFast, otherFast: false, rng: zero })).toBe("normal");
    expect(spawnKind({ sinceFast: 4, otherFast: false, rng: () => 0.99 })).toBe("fast");
    expect(spawnKind({ sinceFast: 9, otherFast: false, rng: () => 0.99 })).toBe("fast");
  });
  it("4번째는 rng 로 반반", () => {
    expect(spawnKind({ sinceFast: 3, otherFast: false, rng: () => 0.1 })).toBe("fast");
    expect(spawnKind({ sinceFast: 3, otherFast: false, rng: () => 0.9 })).toBe("normal");
  });
  it("바닥에 이미 급속이 있으면 언제나 일반(동시에 최대 1개)", () => {
    expect(spawnKind({ sinceFast: 9, otherFast: true, rng: zero })).toBe("normal");
  });
});

describe("판 만들기", () => {
  it("시작 5칸, 공격 단어 각자 하나, 공용 바닥 2개(일반), 모든 단어가 서로 다르다", () => {
    const g = make(4 as 3);
    expect(g.players.map((p) => p.battery)).toEqual([START_BATTERY, START_BATTERY, START_BATTERY]);
    expect(g.players.map((p) => p.order)).toEqual([0, 1, 2]);
    expect(g.slots.map((s) => s.slotId)).toEqual([0, 1]);
    expect(g.slots.map((s) => s.spawnId)).toEqual([1, 2]);
    expect(g.slots.map((s) => s.kind)).toEqual(["normal", "normal"]);
    expect(g.slots.every((s) => s.word !== null && s.respawnAt === null)).toBe(true);
    expect(allScreenWordsDistinct(g)).toBe(true);
    expect(screenWords(g).size).toBe(5);
    expect(g.version).toBe(0);
    expect(g.recentActions).toEqual([]);
  });
  it("최대 4명까지만", () => {
    const five = [...roster, { playerId: "dddd-0004", nickname: "넷", character: "mieum" as const }, { playerId: "eeee-0005", nickname: "다섯", character: "mieum" as const }];
    const g = createBatteryGame({ game: 1, hostId: A, startAt: START, roster: five, rng: zero });
    expect(g.players).toHaveLength(4);
  });
});

describe("자연 방전·시간 제한(advanceGame)", () => {
  it("12초에 생존자 전원 -1, 바뀐 게 없으면 같은 객체", () => {
    const g = make();
    expect(advanceGame(g, START + 11_999)).toBe(g);
    const next = advanceGame(g, START + 12_000);
    expect(next.players.map((p) => p.battery)).toEqual([4, 4, 4]);
    expect(next.drains).toBe(1);
    expect(next.version).toBe(1);
    expect(next.recentActions.at(-1)).toMatchObject({ kind: "drain", delta: -1, at: START + 12_000 });
  });
  it("밀린 방전을 한꺼번에 적용, 0칸이 되면 방전 탈락(단어 제거)", () => {
    let g = patch(make(), B, { battery: 1 });
    g = patch(g, C, { battery: 9 });
    const next = advanceGame(g, START + 24_000);
    expect(P(next, B)).toMatchObject({ battery: 0, attackWord: null, eliminatedAt: START + 12_000 });
    expect(P(next, A).battery).toBe(3);
    expect(P(next, C).battery).toBe(7);
    expect(next.endedAt).toBeNull();
  });
  it("방전으로 한 명만 남으면 최후 1인 승리", () => {
    let g = patch(make(), B, { battery: 1 });
    g = patch(g, C, { battery: 1 });
    const next = advanceGame(g, START + 12_000);
    expect(next.winnerId).toBe(A);
    expect(next.endReason).toBe("survival");
    expect(next.endedAt).toBe(START + 12_000);
  });
  it("모두 동시에 방전되면 승자 없음", () => {
    const g = make(2).players.reduce((acc, p) => patch(acc, p.playerId, { battery: 1 }), make(2));
    const next = advanceGame(g, START + 12_000);
    expect(next.winnerId).toBeNull();
    expect(next.endReason).toBe("wipeout");
  });
  it("120초: 최다 배터리 승리, 동점이면 활동(공격+줍기) 많은 순 → 입장 순", () => {
    let g = make();
    g = patch(g, A, { battery: 20 });
    g = patch(g, B, { battery: 20, attacks: 1, pickups: 1 });
    g = patch(g, C, { battery: 20, pickups: 2 });
    const end = advanceGame(g, START + GAME_LIMIT_MS);
    expect(end.endReason).toBe("timeout");
    expect(end.endedAt).toBe(START + GAME_LIMIT_MS);
    expect(end.winnerId).toBe(B); // B·C 동점 활동 2 → 입장 순
  });
  it("끝난 판은 그대로", () => {
    const g = { ...make(), endedAt: START, endReason: "survival" as const, winnerId: A };
    expect(advanceGame(g, START + 60_000)).toBe(g);
  });
});

describe("바닥 배터리 줍기", () => {
  it("일반 +1, 슬롯은 0.5초 빈 상태(같은 spawnId), 줍기 수·최근 기록·최근 행동", () => {
    const g = make();
    const word = g.slots[0].word;
    const next = ok(applyClaim(g, floorClaim(g, B, 0), START + 1_000, zero));
    expect(P(next, B)).toMatchObject({ battery: 6, pickups: 1 });
    expect(next.slots[0]).toEqual({ slotId: 0, spawnId: 1, word: null, kind: null, respawnAt: START + 1_000 + RESPAWN_MS });
    expect(next.slots[1]).toEqual(g.slots[1]);
    expect(next.recentPickups.at(-1)).toEqual({ slotId: 0, spawnId: 1, byId: B, at: START + 1_000 });
    expect(next.recentActions.at(-1)).toMatchObject({ kind: "pickup", actorId: B, slotId: 0, delta: 1, batteryKind: "normal", word, at: START + 1_000 });
    expect(next.version).toBe(1);
  });
  it("급속 +2, 15칸을 넘지 않고 15칸이면 즉시 완충 승리", () => {
    expect(START_BATTERY).toBe(5);
    expect(FULL_BATTERY).toBe(15);
    let g = patch(make(), C, { battery: FULL_BATTERY - 1 });
    g = { ...g, slots: [{ ...g.slots[0], kind: "fast" }, g.slots[1]] };
    const next = ok(applyClaim(g, floorClaim(g, C, 0), START + 2_000, zero));
    expect(P(next, C).battery).toBe(FULL_BATTERY);
    expect(next.recentActions.at(-1)).toMatchObject({ delta: 2, batteryKind: "fast" });
    expect(next.winnerId).toBe(C);
    expect(next.endReason).toBe("full");
    expect(next.endedAt).toBe(START + 2_000);
  });
  it("선착순: 같은 배터리를 두 번째로 친 사람은 stolen + 먼저 주운 사람", () => {
    const g = make();
    const claimB = floorClaim(g, B, 0);
    const claimC = floorClaim(g, C, 0);
    const after = ok(applyClaim(g, claimB, START + 1_000, zero));
    expect(applyClaim(after, claimC, START + 1_010, zero)).toEqual({ ok: false, reason: "stolen", byId: B });
  });
  it("리스폰된 뒤에 옛 spawnId 로 오면 여전히 stolen(같은 단어가 다시 나와도 spawnId 로 구분)", () => {
    const g = make();
    const claimC = floorClaim(g, C, 1);
    let after = ok(applyClaim(g, floorClaim(g, A, 1), START + 1_000, zero));
    after = tickRespawns(after, START + 1_000 + RESPAWN_MS, zero);
    expect(after.slots[1].spawnId).toBe(3);
    const forged = { ...after, slots: [after.slots[0], { ...after.slots[1], word: claimC.word }] as BatteryGame["slots"] };
    expect(applyClaim(forged, claimC, START + 2_000, zero)).toEqual({ ok: false, reason: "stolen", byId: A });
  });
  it("모르는 spawnId·다른 단어는 late, 이상한 값은 invalid", () => {
    const g = make();
    expect(applyClaim(g, { ...floorClaim(g, B, 0), spawnId: 99 }, START + 1, zero)).toEqual({ ok: false, reason: "late" });
    expect(applyClaim(g, { ...floorClaim(g, B, 0), word: g.slots[1].word ?? "" }, START + 1, zero)).toEqual({ ok: false, reason: "late" });
    expect(applyClaim(g, { ...floorClaim(g, B, 0), word: "없는말말" }, START + 1, zero)).toEqual({ ok: false, reason: "invalid" });
    expect(applyClaim(g, { ...floorClaim(g, "zzzz-9999", 0) }, START + 1, zero)).toEqual({ ok: false, reason: "invalid" });
    expect(applyClaim(g, floorClaim(g, B, 0), START - 1, zero)).toEqual({ ok: false, reason: "invalid" });
  });
  it("자기 줍기를 다시 보내면(중복 전송) invalid 로 조용히 버린다", () => {
    const g = make();
    const claim = floorClaim(g, B, 0);
    const after = ok(applyClaim(g, claim, START + 1_000, zero));
    expect(applyClaim(after, claim, START + 1_100, zero)).toEqual({ ok: false, reason: "invalid" });
  });
  it("탈락한 사람은 주울 수 없다", () => {
    const g = patch(make(), B, { battery: 0, eliminatedAt: START, attackWord: null });
    expect(applyClaim(g, floorClaim(g, B, 0), START + 1, zero)).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("리스폰(tickRespawns)", () => {
  it("0.5초 전에는 그대로, 0.5초가 되면 새 단어·새 spawnId 로 채운다(화면·직전 단어와 겹치지 않음)", () => {
    const g = make();
    const picked = g.slots[0].word as string;
    const after = ok(applyClaim(g, floorClaim(g, B, 0), START + 1_000, zero));
    expect(tickRespawns(after, START + 1_499, zero)).toBe(after);
    const next = tickRespawns(after, START + 1_500, zero);
    expect(next.slots[0].spawnId).toBe(3);
    expect(next.slots[0].word).not.toBeNull();
    expect(next.slots[0].word).not.toBe(picked);
    expect(next.slots[0].kind).toBe("normal");
    expect(next.slots[0].respawnAt).toBeNull();
    expect(next.spawnCount).toBe(3);
    expect(next.version).toBe(after.version + 1);
    expect(allScreenWordsDistinct(next)).toBe(true);
  });
  it("직전에 사라진 단어는 rng 가 같은 칸을 가리켜도 다시 나오지 않는다", () => {
    const g = make();
    const picked = g.slots[0].word as string;
    const at = BATTERY_WORDS.indexOf(picked) / BATTERY_WORDS.length;
    const after = ok(applyClaim(g, floorClaim(g, B, 0), START + 1_000, () => at));
    const next = tickRespawns(after, START + 1_500, () => at);
    expect(next.slots[0].word).not.toBe(picked);
    expect(next.recentWords).toContain(picked);
  });
  it("끝난 판은 리스폰하지 않는다", () => {
    const g = make();
    const after = ok(applyClaim(g, floorClaim(g, B, 0), START + 1_000, zero));
    const ended = { ...after, endedAt: START + 1_200, endReason: "survival" as const, winnerId: B };
    expect(tickRespawns(ended, START + 5_000, zero)).toBe(ended);
  });
  it("5번째 스폰은 급속, 다른 슬롯에 급속이 있으면 일반", () => {
    let g = make();
    const t = (k: number) => START + 1_000 * k;
    // 스폰 3·4·5번: 0번 슬롯을 계속 줍는다(rng 0.99 → 4번째는 일반)
    for (let k = 1; k <= 3; k++) {
      g = ok(applyClaim(g, floorClaim(g, B, 0), t(k), () => 0.99));
      g = tickRespawns(g, t(k) + RESPAWN_MS, () => 0.99);
    }
    expect(g.slots[0].spawnId).toBe(5);
    expect(g.slots[0].kind).toBe("fast");
    expect(g.sinceFast).toBe(0);
    // 1번 슬롯을 여러 번 주워도 0번 급속이 있는 동안에는 일반
    for (let k = 4; k <= 9; k++) {
      g = patch(g, C, { battery: 3 }); // 완충으로 끝나지 않게
      g = ok(applyClaim(g, floorClaim(g, C, 1), t(k), () => 0.99));
      g = tickRespawns(g, t(k) + RESPAWN_MS, () => 0.99);
      expect(g.slots[1].kind).toBe("normal");
    }
    expect(g.slots.filter((s) => s.kind === "fast")).toHaveLength(1);
  });
});

describe("방전 공격", () => {
  it("남의 공격 단어를 치면 그 사람 -1, 공격 단어 교체(직전 단어·화면 단어와 겹치지 않음)", () => {
    const g = make();
    const old = P(g, B).attackWord as string;
    const next = ok(applyClaim(g, attackClaim(g, A, B), START + 1_000, zero));
    expect(P(next, B).battery).toBe(4);
    expect(P(next, B).attackWord).not.toBe(old);
    expect(P(next, A).attacks).toBe(1);
    expect(next.recentWords).toContain(old);
    expect(next.recentActions.at(-1)).toMatchObject({ kind: "attack", actorId: A, targetId: B, delta: -1, word: old });
    expect(allScreenWordsDistinct(next)).toBe(true);
  });
  it("0칸이 되면 방전 탈락(단어 제거), 한 명 남으면 최후 1인", () => {
    let g = make(2);
    g = patch(g, B, { battery: 1 });
    const next = ok(applyClaim(g, attackClaim(g, A, B), START + 1_000, zero));
    expect(P(next, B)).toMatchObject({ battery: 0, attackWord: null, eliminatedAt: START + 1_000 });
    expect(next.winnerId).toBe(A);
    expect(next.endReason).toBe("survival");
  });
  it("이미 바뀐 단어·탈락자는 late, 자기 자신·모르는 대상은 invalid", () => {
    const g = make();
    const stale = attackClaim(g, A, B);
    const after = ok(applyClaim(g, attackClaim(g, C, B), START + 1_000, zero));
    expect(applyClaim(after, stale, START + 1_001, zero)).toEqual({ ok: false, reason: "late" });
    expect(applyClaim(g, attackClaim(g, A, A), START + 1, zero)).toEqual({ ok: false, reason: "invalid" });
    expect(applyClaim(g, { ...attackClaim(g, A, B), targetId: "zzzz-9999" }, START + 1, zero)).toEqual({ ok: false, reason: "invalid" });
  });
  it("판이 이미 끝났으면(밀린 방전으로 끝나도) late", () => {
    let g = make(2);
    g = patch(g, A, { battery: 1 });
    expect(applyClaim(g, attackClaim(g, A, B), START + 12_000, zero)).toEqual({ ok: false, reason: "late" });
  });
});

describe("이탈 탈락(dropLeavers)", () => {
  it("밀린 방전을 먼저 적용한 뒤 이탈자 0칸·단어 제거·left", () => {
    const g = make();
    const next = dropLeavers(g, [B], START + 13_000);
    expect(P(next, B)).toMatchObject({ battery: 0, attackWord: null, left: true, eliminatedAt: START + 13_000 });
    expect(P(next, A).battery).toBe(4);
    expect(next.endedAt).toBeNull();
  });
  it("생존자 1명 이하면 즉시 종료", () => {
    const next = dropLeavers(make(2), [B], START + 1_000);
    expect(next.winnerId).toBe(A);
    expect(next.endReason).toBe("survival");
  });
  it("방장·이미 탈락한 사람·모르는 사람은 무시(같은 객체)", () => {
    const g = patch(make(), C, { battery: 0, eliminatedAt: START, attackWord: null });
    expect(dropLeavers(g, [A, C, "zzzz-9999"], START + 1_000)).toBe(g);
  });
});

describe("순위", () => {
  it("승자 → 생존자(배터리 → 활동) → 탈락자(늦게 탈락 → 활동 → 입장) → 이탈자", () => {
    const four = [...roster, { playerId: "dddd-0004", nickname: "넷", character: "mieum" as const }];
    let g = createBatteryGame({ game: 1, hostId: A, startAt: START, roster: four, rng: zero });
    g = patch(g, A, { battery: 0, eliminatedAt: START + 5_000, left: true, attackWord: null });
    g = patch(g, B, { battery: 0, eliminatedAt: START + 2_000, attackWord: null });
    g = patch(g, C, { battery: 0, eliminatedAt: START + 9_000, attackWord: null });
    g = { ...g, winnerId: "dddd-0004", endedAt: START + 9_000, endReason: "survival" };
    expect(rankPlayers(g).map((p) => p.playerId)).toEqual(["dddd-0004", C, B, A]);
  });
  it("생존자 동점은 활동 많은 순, 탈락 동시각은 활동 → 입장 순", () => {
    let g = make();
    g = patch(g, A, { battery: 0, eliminatedAt: START + 1, attackWord: null });
    g = patch(g, B, { battery: 0, eliminatedAt: START + 1, attackWord: null, pickups: 2 });
    expect(rankPlayers(g).map((p) => p.playerId)).toEqual([C, B, A]);
    expect(activity(P(g, B))).toBe(2);
  });
});

describe("첫 초성이 겹치지 않게 고르기", () => {
  const initials = (g: BatteryGame) =>
    [...g.players.map((p) => p.attackWord), ...g.slots.map((s) => s.word)].filter((w): w is string => w !== null).map(initialOf);
  const distinct = (xs: readonly string[]) => new Set(xs).size === xs.length;
  const seeded = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const four: RosterEntry[] = [...roster, { playerId: "dddd-0004", nickname: "넷", character: "mieum" }];

  it("initialOf: 첫 자모(된소리는 따로)", () => {
    expect(initialOf("거미")).toBe("ㄱ");
    expect(initialOf("까치")).toBe("ㄲ");
    expect(initialOf("오리")).toBe("ㅇ");
  });

  it("pickFreshWord: 막힌 단어를 먼저 피하고, 그다음 피할 초성과 다른 단어를 고른다", () => {
    const pool = ["가나", "고래", "다라", "마바"];
    expect(pickFreshWord(new Set(), new Set(["ㄱ"]), zero, pool)).toBe("다라");
    expect(pickFreshWord(new Set(["다라"]), new Set(["ㄱ"]), zero, pool)).toBe("마바");
  });

  it("pickFreshWord: 초성이 다른 후보가 없으면 막힌 단어만 피해 고른다(항상 뽑힌다)", () => {
    const pool = ["가나", "고래"];
    expect(pickFreshWord(new Set(["가나"]), new Set(["ㄱ"]), zero, pool)).toBe("고래");
    expect(() => pickFreshWord(new Set(["가나", "고래"]), new Set(), zero, pool)).toThrow();
  });

  it("새 판(4명): 화면 단어의 첫 초성이 모두 다르다(여러 난수)", () => {
    for (let s = 1; s <= 40; s++) {
      const g = createBatteryGame({ game: 1, hostId: A, startAt: START, roster: four, rng: seeded(s) });
      expect(initials(g)).toHaveLength(four.length + 2); // 전체 6개가 다르면 누가 보든(상대 3 + 바닥 2) 5개도 다르다
      expect(distinct(initials(g))).toBe(true);
      expect(allScreenWordsDistinct(g)).toBe(true);
    }
  });

  it("공격 교체·줍기 리스폰 뒤에도 첫 초성이 겹치지 않고, 직전 단어도 다시 나오지 않는다", () => {
    const rng = seeded(7);
    let g = createBatteryGame({ game: 1, hostId: A, startAt: START, roster: four, rng });
    let t = START + 100;
    for (let i = 0; i < 30; i++) {
      t += 50;
      if (i % 2 === 0) {
        const target = [B, C, "dddd-0004"][i % 3];
        g = patch(g, target, { battery: 5 });
        const before = P(g, target).attackWord;
        g = ok(applyClaim(g, attackClaim(g, A, target), t, rng));
        expect(P(g, target).attackWord).not.toBe(before);
      } else {
        const slotId = (i % 4 === 1 ? 0 : 1) as 0 | 1;
        g = patch(g, B, { battery: 5 });
        g = ok(applyClaim(g, floorClaim(g, B, slotId), t, rng));
        t += RESPAWN_MS;
        g = tickRespawns(g, t, rng);
      }
      expect(distinct(initials(g))).toBe(true);
      expect(allScreenWordsDistinct(g)).toBe(true);
      const screen = screenWords(g);
      expect(g.recentWords.some((w) => screen.has(w))).toBe(false);
    }
  });
});

describe("최근 행동(recentActions)", () => {
  it("행동마다 seq 가 1씩 오르고, 최근 RECENT_ACTIONS_MAX 개만 남는다", () => {
    let g = make();
    let t = START + 100;
    for (let i = 0; i < RECENT_ACTIONS_MAX + 3; i++) {
      t += 10;
      g = patch(g, B, { battery: 5 });
      g = ok(applyClaim(g, attackClaim(g, A, B), t, zero));
    }
    expect(g.recentActions).toHaveLength(RECENT_ACTIONS_MAX);
    expect(g.recentActions.map((a) => a.seq)).toEqual([4, 5, 6, 7, 8, 9]);
    expect(RECENT_ACTIONS_MAX).toBe(6);
  });

  it("한 번에 밀린 방전 여러 번 + 청구도 모두 순서대로 남는다(앞 행동이 빠지지 않음)", () => {
    const g = make();
    const next = ok(applyClaim(g, floorClaim(g, B, 0), START + 24_500, zero));
    expect(next.recentActions.map((a) => a.kind)).toEqual(["drain", "drain", "pickup"]);
    expect(next.recentActions.map((a) => a.seq)).toEqual([1, 2, 3]);
  });
});

describe("단어 모음(wordPacks)", () => {
  it("선택한 단어 모음에서만 초기 단어·공격 교체 단어·리스폰 단어가 나오고 청구도 통과한다", () => {
    const idiomPool = new Set(getBatteryWordPool(["idiom"]));
    const g = createBatteryGame({ game: 1, hostId: A, startAt: START, roster, rng: zero, wordPacks: ["idiom"] });
    expect(g.wordPacks).toEqual(["idiom"]);
    for (const p of g.players) expect(idiomPool.has(p.attackWord!)).toBe(true);
    for (const s of g.slots) expect(idiomPool.has(s.word!)).toBe(true);

    // 공격 성공 시 새 단어도 사자성어 풀에서
    const afterAtk = ok(applyClaim(g, attackClaim(g, A, B), START + 1_000, zero));
    expect(idiomPool.has(P(afterAtk, B).attackWord!)).toBe(true);

    // 바닥 줍기 후 리스폰 단어도 사자성어 풀에서
    const afterPick = ok(applyClaim(afterAtk, floorClaim(afterAtk, A, 0), START + 1_500, zero));
    const afterRespawn = tickRespawns(afterPick, START + 1_500 + RESPAWN_MS, zero);
    expect(idiomPool.has(afterRespawn.slots[0].word!)).toBe(true);
  });
});
