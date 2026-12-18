import { describe, expect, it } from "vitest";
import {
  GAME_LIMIT_MS,
  START_TUBES,
  WIN_TUBES,
  advanceGame,
  aliveCount,
  applyClaim,
  boardWords,
  createTubeGame,
  dropLeavers,
  nextSinkInfo,
  pickWord,
  playerOf,
  rankPlayers,
  sinkTimeMs,
  sinksDue,
  type RosterEntry,
  type TubeGame,
  type TubePlayer,
} from "./engine";
import { TUBE_WORDS } from "./words";

/** 순서대로 0, 0.37, 0.74 … 를 돌려주는 결정적 난수 */
const seq = () => {
  let i = 0;
  return () => {
    i += 1;
    return (i * 0.37) % 1;
  };
};

const roster = (n: number): RosterEntry[] =>
  ["a", "b", "c", "d"].slice(0, n).map((id, i) => ({ playerId: `player-${id}`, nickname: `닉${i + 1}`, character: "mieum" as const }));

const START = 1_000_000;
const make = (n = 3): TubeGame => createTubeGame({ game: 1, hostId: "player-a", startAt: START, roster: roster(n), rng: seq() });

const p = (g: TubeGame, id: string): TubePlayer => {
  const found = playerOf(g, `player-${id}`);
  if (!found) throw new Error(id);
  return found;
};

/** 특정 플레이어 상태를 바꾼 사본(테스트 준비용) */
const patch = (g: TubeGame, id: string, next: Partial<TubePlayer>): TubeGame => ({
  ...g,
  players: g.players.map((pl) => (pl.playerId === `player-${id}` ? { ...pl, ...next } : pl)),
});

const allWords = (g: TubeGame): string[] => g.players.flatMap((pl) => [pl.attackWord, pl.healWord]).filter((w): w is string => w !== null);

describe("침몰 시간 계산", () => {
  it("처음 60초는 12초마다, 그 뒤는 8초마다", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(sinkTimeMs)).toEqual([12_000, 24_000, 36_000, 48_000, 60_000, 68_000, 76_000, 84_000]);
  });

  it("경과 시간 → 지금까지 있어야 할 침몰 횟수(경계 포함)", () => {
    expect(sinksDue(-500)).toBe(0);
    expect(sinksDue(0)).toBe(0);
    expect(sinksDue(11_999)).toBe(0);
    expect(sinksDue(12_000)).toBe(1);
    expect(sinksDue(59_999)).toBe(4);
    expect(sinksDue(60_000)).toBe(5);
    expect(sinksDue(67_999)).toBe(5);
    expect(sinksDue(68_000)).toBe(6);
    expect(sinksDue(116_000)).toBe(12);
  });

  it("다음 침몰까지 남은 시간", () => {
    expect(nextSinkInfo(0)).toEqual({ kind: "sink", ms: 12_000 });
    expect(nextSinkInfo(11_000)).toEqual({ kind: "sink", ms: 1_000 });
    expect(nextSinkInfo(12_000)).toEqual({ kind: "sink", ms: 12_000 });
    expect(nextSinkInfo(61_000)).toEqual({ kind: "sink", ms: 7_000 });
    // 시작 전(카운트다운)에는 첫 침몰까지 전체
    expect(nextSinkInfo(-2_000)).toEqual({ kind: "sink", ms: 14_000 });
  });

  it("다음 침몰이 시간 제한 뒤면 제한까지 남은 시간을 알려 준다", () => {
    expect(nextSinkInfo(117_000)).toEqual({ kind: "limit", ms: 3_000 });
    expect(nextSinkInfo(GAME_LIMIT_MS + 5)).toEqual({ kind: "limit", ms: 0 });
  });

  it("아무도 치지 않으면 시작 튜브가 모두 가라앉아 2분 안에 끝난다", () => {
    const g = advanceGame(make(4), START + 48_000);
    expect(g.endedAt).toBe(START + 48_000);
    expect(aliveCount(g)).toBe(0);
    expect(g.endedAt! - START).toBeLessThan(120_000);
  });

  it("가장 많이 가질 수 있는 7칸도 2분 안에 다 가라앉는다", () => {
    let elapsed = 0;
    let k = 0;
    while (k < WIN_TUBES - 1) elapsed = sinkTimeMs(++k);
    expect(elapsed).toBeLessThan(GAME_LIMIT_MS);
  });

  it("2분 제한에 닿으면 반드시 끝난다(서로 회복만 해도)", () => {
    let g = make(2);
    g = patch(g, "a", { tubes: 6 });
    g = patch(g, "b", { tubes: 7 });
    // 116초까지의 침몰 12번은 이미 적용됐고, 그 사이 회복으로 버텼다고 치자
    const ended = advanceGame({ ...g, sinks: sinksDue(GAME_LIMIT_MS) }, START + GAME_LIMIT_MS);
    expect(ended.endedAt).toBe(START + GAME_LIMIT_MS);
    expect(ended.endReason).toBe("timeout");
  });
});

describe("판 만들기", () => {
  it("모두 튜브 4칸, 공격·회복 단어가 하나씩, 방 전체에서 서로 다른 단어", () => {
    const g = make(4);
    expect(g.players).toHaveLength(4);
    for (const pl of g.players) {
      expect(pl.tubes).toBe(START_TUBES);
      expect(TUBE_WORDS).toContain(pl.attackWord);
      expect(TUBE_WORDS).toContain(pl.healWord);
      expect(pl.eliminatedAt).toBeNull();
    }
    const words = allWords(g);
    expect(new Set(words).size).toBe(8);
    expect(boardWords(g).size).toBe(8);
  });

  it("입장 순서(order)를 지키고 버전·침몰 수는 0 에서 시작", () => {
    const g = make(3);
    expect(g.players.map((pl) => [pl.playerId, pl.order])).toEqual([
      ["player-a", 0],
      ["player-b", 1],
      ["player-c", 2],
    ]);
    expect(g.version).toBe(0);
    expect(g.sinks).toBe(0);
    expect(g.endedAt).toBeNull();
  });

  it("pickWord: 쓰는 중인 단어는 고르지 않는다(난수가 같은 칸을 가리켜도)", () => {
    const used = new Set(TUBE_WORDS.slice(0, TUBE_WORDS.length - 1));
    expect(pickWord(used, () => 0)).toBe(TUBE_WORDS[TUBE_WORDS.length - 1]);
    expect(pickWord(new Set(), () => 0.9999999)).toBe(TUBE_WORDS[TUBE_WORDS.length - 1]);
  });
});

describe("단어 청구(claim)", () => {
  const at = START + 1_000;

  it("남의 공격 단어를 치면 그 사람 튜브 -1, 공격 수 +1, 그 공격 단어는 새 단어로", () => {
    const g = make(3);
    const word = p(g, "b").attackWord!;
    const r = applyClaim(g, { playerId: "player-a", word }, at, seq());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(p(r.game, "b").tubes).toBe(3);
    expect(p(r.game, "a").attacks).toBe(1);
    expect(p(r.game, "b").attackWord).not.toBe(word);
    expect(new Set(allWords(r.game)).size).toBe(6);
    expect(r.game.version).toBe(1);
    expect(r.outcome).toEqual({ kind: "attack", by: "player-a", target: "player-b", eliminated: false });
  });

  it("새 단어는 지금 떠 있는 어떤 단어와도 겹치지 않는다(난수가 계속 같은 단어를 가리켜도)", () => {
    const g = make(4);
    const word = p(g, "b").attackWord!;
    const r = applyClaim(g, { playerId: "player-a", word }, at, () => 0);
    if (!r.ok) throw new Error("claim");
    const words = allWords(r.game);
    expect(new Set(words).size).toBe(words.length);
    expect(words).not.toContain(word);
  });

  it("내 회복 단어를 치면 내 튜브 +1, 회복 단어 교체", () => {
    const g = make(2);
    const word = p(g, "a").healWord!;
    const r = applyClaim(g, { playerId: "player-a", word }, at, seq());
    if (!r.ok) throw new Error("claim");
    expect(p(r.game, "a").tubes).toBe(5);
    expect(p(r.game, "a").heals).toBe(1);
    expect(p(r.game, "a").healWord).not.toBe(word);
    expect(r.outcome).toEqual({ kind: "heal", by: "player-a" });
  });

  it("남의 회복 단어나 내 공격 단어는 칠 수 없다", () => {
    const g = make(2);
    expect(applyClaim(g, { playerId: "player-a", word: p(g, "b").healWord! }, at, seq())).toEqual({ ok: false, reason: "late" });
    expect(applyClaim(g, { playerId: "player-a", word: p(g, "a").attackWord! }, at, seq())).toEqual({ ok: false, reason: "late" });
  });

  it("이미 다른 사람이 먹어 교체된 단어는 늦음(late)", () => {
    const g = make(3);
    const word = p(g, "c").attackWord!;
    const first = applyClaim(g, { playerId: "player-a", word }, at, seq());
    if (!first.ok) throw new Error("claim");
    expect(applyClaim(first.game, { playerId: "player-b", word }, at + 10, seq())).toEqual({ ok: false, reason: "late" });
  });

  it("목록에 없는 단어·모르는 사람·시작 전·끝난 뒤·탈락자는 받지 않는다", () => {
    const g = make(2);
    const word = p(g, "b").attackWord!;
    expect(applyClaim(g, { playerId: "player-a", word: "없는말" }, at, seq()).ok).toBe(false);
    expect(applyClaim(g, { playerId: "player-z", word }, at, seq()).ok).toBe(false);
    expect(applyClaim(g, { playerId: "player-a", word }, START - 1, seq()).ok).toBe(false);
    expect(applyClaim({ ...g, endedAt: at }, { playerId: "player-a", word }, at, seq()).ok).toBe(false);
    const out = patch(g, "a", { tubes: 0, eliminatedAt: at, attackWord: null, healWord: null });
    expect(applyClaim(out, { playerId: "player-a", word }, at, seq()).ok).toBe(false);
  });

  it("공격으로 0칸이 되면 탈락(풍덩): 단어가 사라지고 마지막 일격이 기록된다", () => {
    let g = make(3);
    g = patch(g, "b", { tubes: 1 });
    const r = applyClaim(g, { playerId: "player-a", word: p(g, "b").attackWord! }, at, seq());
    if (!r.ok) throw new Error("claim");
    const b = p(r.game, "b");
    expect(b.tubes).toBe(0);
    expect(b.eliminatedAt).toBe(at);
    expect(b.attackWord).toBeNull();
    expect(b.healWord).toBeNull();
    expect(r.game.lastBlow).toEqual({ by: "player-a", target: "player-b" });
    expect(r.game.endedAt).toBeNull(); // 아직 둘 남음
    expect(r.outcome).toMatchObject({ eliminated: true });
  });

  it("공격으로 생존자가 1명이 되면 그 사람 승리(최후 생존)", () => {
    let g = make(2);
    g = patch(g, "b", { tubes: 1 });
    const r = applyClaim(g, { playerId: "player-a", word: p(g, "b").attackWord! }, at, seq());
    if (!r.ok) throw new Error("claim");
    expect(r.game.winnerId).toBe("player-a");
    expect(r.game.endReason).toBe("survival");
    expect(r.game.endedAt).toBe(at);
  });

  it("회복으로 8칸에 닿으면 즉시 구조 승리", () => {
    let g = make(3);
    g = patch(g, "c", { tubes: 7 });
    const r = applyClaim(g, { playerId: "player-c", word: p(g, "c").healWord! }, at, seq());
    if (!r.ok) throw new Error("claim");
    expect(p(r.game, "c").tubes).toBe(WIN_TUBES);
    expect(r.game.winnerId).toBe("player-c");
    expect(r.game.endReason).toBe("rescue");
  });

  it("청구 전에 밀린 침몰을 먼저 적용한다(침몰로 이미 끝났으면 늦음)", () => {
    let g = make(2);
    g = patch(g, "a", { tubes: 1 });
    g = patch(g, "b", { tubes: 1 });
    const r = applyClaim(g, { playerId: "player-a", word: p(g, "b").attackWord! }, START + 12_500, seq());
    expect(r).toEqual({ ok: false, reason: "late" });
  });

  it("원본 상태를 바꾸지 않는다(순수)", () => {
    const g = make(2);
    const before = JSON.stringify(g);
    applyClaim(g, { playerId: "player-a", word: p(g, "b").attackWord! }, at, seq());
    expect(JSON.stringify(g)).toBe(before);
  });
});

describe("자연 침몰(advanceGame)", () => {
  it("12초가 지나면 생존자 전원 -1, 버전 +1", () => {
    const g = advanceGame(make(3), START + 12_000);
    expect(g.players.map((pl) => pl.tubes)).toEqual([3, 3, 3]);
    expect(g.sinks).toBe(1);
    expect(g.version).toBe(1);
  });

  it("침몰할 때가 아니면 같은 객체를 그대로 돌려준다", () => {
    const g = make(3);
    expect(advanceGame(g, START + 5_000)).toBe(g);
  });

  it("밀린 침몰을 한 번에 적용하고, 탈락 시각은 그 침몰 시각", () => {
    let g = make(3);
    g = patch(g, "a", { tubes: 1 });
    g = patch(g, "b", { tubes: 2 });
    g = patch(g, "c", { tubes: 6 });
    const after = advanceGame(g, START + 30_000);
    expect(after.sinks).toBe(2);
    expect(p(after, "a").eliminatedAt).toBe(START + 12_000);
    expect(p(after, "b").eliminatedAt).toBe(START + 24_000);
    expect(after.winnerId).toBe("player-c");
    expect(after.endReason).toBe("survival");
    expect(after.endedAt).toBe(START + 24_000);
    expect(p(after, "c").tubes).toBe(4);
  });

  it("탈락자는 더 가라앉지 않는다", () => {
    let g = make(3);
    g = patch(g, "a", { tubes: 0, eliminatedAt: START + 500, attackWord: null, healWord: null });
    const after = advanceGame(g, START + 12_000);
    expect(p(after, "a").tubes).toBe(0);
    expect(p(after, "a").eliminatedAt).toBe(START + 500);
  });

  it("모두 같은 침몰로 0칸이 되면 승자 없음(wipeout)", () => {
    let g = make(2);
    g = patch(g, "a", { tubes: 1 });
    g = patch(g, "b", { tubes: 1 });
    const after = advanceGame(g, START + 12_000);
    expect(after.winnerId).toBeNull();
    expect(after.endReason).toBe("wipeout");
  });

  it("끝난 판은 더 바뀌지 않는다", () => {
    const g = { ...make(2), endedAt: START + 1 };
    expect(advanceGame(g, START + 100_000)).toBe(g);
  });

  it("시간 제한: 튜브가 가장 많은 생존자가 승리(같으면 공격 수, 입장 순)", () => {
    let g = make(3);
    g = patch(g, "a", { tubes: 7, attacks: 1 });
    g = patch(g, "b", { tubes: 7, attacks: 3 });
    g = patch(g, "c", { tubes: 7, attacks: 3 });
    const ended = advanceGame({ ...g, sinks: 12 }, START + GAME_LIMIT_MS);
    expect(ended.winnerId).toBe("player-b");
  });
});

describe("순위(rankPlayers)", () => {
  it("승자 1위, 나머지는 늦게 탈락한 순", () => {
    let g = make(4);
    g = patch(g, "a", { tubes: 0, eliminatedAt: START + 10_000 });
    g = patch(g, "b", { tubes: 0, eliminatedAt: START + 30_000 });
    g = patch(g, "c", { tubes: 0, eliminatedAt: START + 20_000 });
    g = { ...g, winnerId: "player-d", endedAt: START + 30_000, endReason: "survival" };
    expect(rankPlayers(g).map((pl) => pl.playerId)).toEqual(["player-d", "player-b", "player-c", "player-a"]);
  });

  it("같은 침몰로 함께 탈락하면 공격 수가 많은 순, 같으면 입장 순", () => {
    let g = make(4);
    const t = START + 48_000;
    g = patch(g, "a", { tubes: 0, eliminatedAt: t, attacks: 1 });
    g = patch(g, "b", { tubes: 0, eliminatedAt: t, attacks: 2 });
    g = patch(g, "c", { tubes: 0, eliminatedAt: t, attacks: 1 });
    g = patch(g, "d", { tubes: 0, eliminatedAt: t, attacks: 0 });
    g = { ...g, winnerId: null, endedAt: t, endReason: "wipeout" };
    expect(rankPlayers(g).map((pl) => pl.playerId)).toEqual(["player-b", "player-a", "player-c", "player-d"]);
  });

  it("구조 승리로 끝나면 아직 떠 있던 사람은 탈락자보다 위(튜브 많은 순)", () => {
    let g = make(4);
    g = patch(g, "a", { tubes: 0, eliminatedAt: START + 20_000 });
    g = patch(g, "b", { tubes: 2 });
    g = patch(g, "c", { tubes: 5 });
    g = patch(g, "d", { tubes: 8 });
    g = { ...g, winnerId: "player-d", endedAt: START + 25_000, endReason: "rescue" };
    expect(rankPlayers(g).map((pl) => pl.playerId)).toEqual(["player-d", "player-c", "player-b", "player-a"]);
  });

  it("경기 중에도 계산할 수 있다(승자 없음)", () => {
    const g = make(2);
    expect(rankPlayers(g).map((pl) => pl.playerId)).toEqual(["player-a", "player-b"]);
  });
});

describe("이탈 탈락(dropLeavers)", () => {
  const at = START + 5_000;

  it("나간 사람은 탈락: 0칸, 공격·회복 단어가 사라지고 이탈로 표시, 버전 +1", () => {
    const g = make(3);
    const after = dropLeavers(g, ["player-b"], at);
    const b = p(after, "b");
    expect(b.eliminatedAt).toBe(at);
    expect(b.tubes).toBe(0);
    expect(b.attackWord).toBeNull();
    expect(b.healWord).toBeNull();
    expect(b.left).toBe(true);
    expect(after.version).toBe(g.version + 1);
    expect(after.endedAt).toBeNull(); // 아직 둘 남음
    expect(allWords(after)).toHaveLength(4);
  });

  it("생존자가 1명 남으면 그 사람이 즉시 승리", () => {
    const after = dropLeavers(make(2), ["player-b"], at);
    expect(after.winnerId).toBe("player-a");
    expect(after.endReason).toBe("survival");
    expect(after.endedAt).toBe(at);
  });

  it("남은 사람이 0명이면 승자 없이 끝난다", () => {
    let g = make(3);
    g = patch(g, "a", { tubes: 0, eliminatedAt: START + 1_000, attackWord: null, healWord: null });
    const after = dropLeavers(g, ["player-b", "player-c"], at);
    expect(after.winnerId).toBeNull();
    expect(after.endReason).toBe("wipeout");
    expect(after.endedAt).toBe(at);
  });

  it("방장·이미 탈락한 사람·모르는 사람은 무시(바뀐 게 없으면 같은 객체)", () => {
    let g = make(3);
    g = patch(g, "c", { tubes: 0, eliminatedAt: START + 1_000, attackWord: null, healWord: null });
    expect(dropLeavers(g, ["player-a", "player-c", "player-z"], at)).toBe(g);
    expect(p(dropLeavers(g, ["player-c"], at), "c").eliminatedAt).toBe(START + 1_000);
    expect(dropLeavers(g, [], at)).toBe(g);
  });

  it("끝난 판은 바꾸지 않는다", () => {
    const g = { ...make(2), endedAt: START + 1 };
    expect(dropLeavers(g, ["player-b"], at)).toBe(g);
  });

  it("밀린 침몰을 먼저 적용한다", () => {
    const after = dropLeavers(make(3), ["player-b"], START + 12_500);
    expect(after.sinks).toBe(1);
    expect(p(after, "a").tubes).toBe(START_TUBES - 1);
    expect(p(after, "b").eliminatedAt).toBe(START + 12_500);
  });

  it("순위: 이탈 탈락은 다른 탈락자보다 아래", () => {
    let g = make(4);
    g = patch(g, "a", { tubes: 0, eliminatedAt: START + 10_000 });
    g = dropLeavers(g, ["player-b"], START + 11_000);
    g = patch(g, "c", { tubes: 0, eliminatedAt: START + 20_000 });
    g = { ...g, winnerId: "player-d", endedAt: START + 20_000, endReason: "survival" };
    expect(rankPlayers(g).map((pl) => pl.playerId)).toEqual(["player-d", "player-c", "player-a", "player-b"]);
  });
});
