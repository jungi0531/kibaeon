import { describe, expect, it } from "vitest";
import { createTubeGame, type TubeGame, type TubePlayer } from "./engine";
import { rematchHint, resultHeadline, waitingHint, floatLevel, opponentsOf, resultRows, startCountdownSeconds, tubeCharacterState, tubeChanges, tubeInviteUrl, tubeNames } from "./view";

const make = (nicknames: string[]): TubeGame =>
  createTubeGame({
    game: 1,
    hostId: "p0-000000",
    startAt: 10_000,
    roster: nicknames.map((nickname, i) => ({ playerId: `p${i}-000000`, nickname, character: "mieum" as const })),
    rng: () => 0.1,
  });
const set = (g: TubeGame, i: number, next: Partial<TubePlayer>): TubeGame => ({
  ...g,
  players: g.players.map((p, j) => (j === i ? { ...p, ...next } : p)),
});

describe("튜브 화면 계산", () => {
  it("같은 닉네임은 입장 순으로 (2) 를 붙인다", () => {
    const names = tubeNames(make(["철수", "영희", "철수"]));
    expect(names.get("p0-000000")).toBe("철수");
    expect(names.get("p2-000000")).toBe("철수(2)");
    expect(names.get("p1-000000")).toBe("영희");
  });

  it("떠 있는 높이: 칸이 많을수록 높게(0~1), 탈락은 0", () => {
    expect(floatLevel(0)).toBe(0);
    expect(floatLevel(4)).toBe(0.5);
    expect(floatLevel(8)).toBe(1);
    expect(floatLevel(12)).toBe(1);
    expect(floatLevel(-1)).toBe(0);
  });

  it("상대 목록: 나를 빼고 입장 순(최대 3명)", () => {
    const g = make(["가", "나", "다", "라"]);
    expect(opponentsOf(g, "p1-000000").map((p) => p.playerId)).toEqual(["p0-000000", "p2-000000", "p3-000000"]);
  });

  it("시작 카운트다운 초(올림, 0 아래로 안 감)", () => {
    const g = make(["가", "나"]);
    expect(startCountdownSeconds(g, 7_000)).toBe(3);
    expect(startCountdownSeconds(g, 9_001)).toBe(1);
    expect(startCountdownSeconds(g, 10_500)).toBe(0);
  });

  it("상태 변화: 튜브가 줄면 피격, 새로 탈락하면 풍덩, 늘면 회복", () => {
    const prev = make(["가", "나", "다"]);
    let next = set(prev, 0, { tubes: 3 });
    next = set(next, 1, { tubes: 0, eliminatedAt: 11_000 });
    next = set(next, 2, { tubes: 5 });
    expect(tubeChanges(prev, next)).toEqual({ hit: ["p0-000000"], sunk: ["p1-000000"], healed: ["p2-000000"] });
  });

  it("상태 변화: 이전이 없거나 다른 판이면 없음", () => {
    const g = make(["가", "나"]);
    expect(tubeChanges(null, g)).toEqual({ hit: [], sunk: [], healed: [] });
    expect(tubeChanges({ ...g, game: 0, players: g.players.map((p) => ({ ...p, tubes: 8 })) }, g)).toEqual({ hit: [], sunk: [], healed: [] });
  });

  it("결과표: 순위·이름·튜브·생존·타이틀·나", () => {
    let g = make(["가", "나", "다"]);
    g = set(g, 1, { tubes: 0, eliminatedAt: 20_000 });
    g = set(g, 2, { tubes: 0, eliminatedAt: 30_000, attacks: 2 });
    g = set(g, 0, { tubes: 2 });
    g = { ...g, winnerId: "p0-000000", endReason: "survival", endedAt: 30_000, lastBlow: { by: "p0-000000", target: "p2-000000" } };
    const rows = resultRows(g, "p2-000000");
    expect(rows.map((r) => [r.rank, r.name, r.tubes, r.alive, r.title, r.isMe])).toEqual([
      [1, "가", 2, true, "끝까지 버팀", false],
      [2, "다", 0, false, "최다 공격", true],
      [3, "나", 0, false, null, false],
    ]);
    expect(rows.every((r) => r.left === false)).toBe(true);
  });

  it("결과표: 나가서 탈락한 사람은 left 로 표시", () => {
    let g = make(["가", "나"]);
    g = set(g, 1, { tubes: 0, eliminatedAt: 20_000, left: true });
    g = { ...g, winnerId: "p0-000000", endReason: "survival", endedAt: 20_000 };
    expect(resultRows(g, "p0-000000").map((r) => [r.name, r.left])).toEqual([
      ["가", false],
      ["나", true],
    ]);
  });
});

describe("캐릭터 자세·초대 링크", () => {
  it("탈락 → lose, 승자 → win, 막 맞음 → hit, 그 외 idle", () => {
    expect(tubeCharacterState({ alive: false, winner: false, hit: true })).toBe("lose");
    expect(tubeCharacterState({ alive: true, winner: true, hit: true })).toBe("win");
    expect(tubeCharacterState({ alive: true, winner: false, hit: true })).toBe("hit");
    expect(tubeCharacterState({ alive: true, winner: false, hit: false })).toBe("idle");
  });

  it("초대 링크는 /tube/{code}", () => {
    expect(tubeInviteUrl("https://example.com/", "K7P2QX")).toBe("https://example.com/tube/K7P2QX");
    expect(tubeInviteUrl("", "K7P2QX")).toBe("/tube/K7P2QX");
  });
});

describe("안내 문구", () => {
  const ended = (winnerId: string | null, endReason: TubeGame["endReason"]): TubeGame => ({ ...make(["가", "나"]), winnerId, endReason, endedAt: 1 });

  it("결과 제목: 내가 이기면 구조·생존, 남이 이기면 그 사람 이름, 모두 가라앉으면 따로", () => {
    expect(resultHeadline(ended("p0-000000", "rescue"), "p0-000000")).toBe("구조 성공! 1등이에요");
    expect(resultHeadline(ended("p0-000000", "survival"), "p0-000000")).toBe("끝까지 버텼어요! 1등이에요");
    expect(resultHeadline(ended("p0-000000", "timeout"), "p0-000000")).toBe("끝까지 버텼어요! 1등이에요");
    expect(resultHeadline(ended("p1-000000", "rescue"), "p0-000000")).toBe("나님이 구조됐어요");
    expect(resultHeadline(ended("p1-000000", "survival"), "p0-000000")).toBe("나님이 끝까지 버텼어요");
    expect(resultHeadline(ended(null, "wipeout"), "p0-000000")).toBe("모두 풍덩! 가라앉았어요");
  });

  it("다시 하기 안내", () => {
    expect(rematchHint({ isHost: true, canStart: true, asked: false })).toBe("");
    expect(rematchHint({ isHost: true, canStart: false, asked: false })).toBe("함께할 친구가 한 명 더 있어야 해요");
    expect(rematchHint({ isHost: false, canStart: false, asked: false })).toBe("누르면 방장에게 다시 하자고 알려요");
    expect(rematchHint({ isHost: false, canStart: false, asked: true })).toBe("방장에게 알렸어요. 곧 새 판이 시작돼요");
  });

  it("대기실 안내", () => {
    expect(waitingHint({ seated: 1, isHost: true })).toBe("친구가 한 명 이상 들어오면 시작할 수 있어요");
    expect(waitingHint({ seated: 2, isHost: true })).toBe("다 모였으면 시작을 눌러요");
    expect(waitingHint({ seated: 3, isHost: false })).toBe("방장이 시작하면 바로 시작해요");
  });
});
