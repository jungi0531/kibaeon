import { describe, expect, it } from "vitest";
import { createTubeGame, type TubeGame } from "./engine";
import { TUBE_BROADCAST_EVENT, parseTubeEvent, parseTubeGame, tubeChannelName } from "./protocol";

const game = (): TubeGame =>
  createTubeGame({
    game: 2,
    hostId: "host-0001",
    startAt: 5_000,
    roster: [
      { playerId: "host-0001", nickname: "방장", character: "mieum" },
      { playerId: "guest-0002", nickname: "손님", character: "siot" },
    ],
    rng: () => 0.3,
  });

/** JSON 을 거친 값(네트워크로 온 것처럼) */
const wire = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

describe("튜브 프로토콜", () => {
  it("채널 이름은 대결(room:)과 겹치지 않는다", () => {
    expect(tubeChannelName("K7P2QX")).toBe("tube:K7P2QX");
    expect(TUBE_BROADCAST_EVENT).toBe("tube");
  });

  it("claim / late / sync / rematch", () => {
    expect(parseTubeEvent({ type: "claim", playerId: "guest-0002", game: 2, word: "사과" })).toEqual({
      type: "claim",
      playerId: "guest-0002",
      game: 2,
      word: "사과",
    });
    expect(parseTubeEvent({ type: "late", playerId: "host-0001", game: 2, to: "guest-0002", word: "사과" })).toEqual({
      type: "late",
      playerId: "host-0001",
      game: 2,
      to: "guest-0002",
      word: "사과",
    });
    expect(parseTubeEvent({ type: "sync", playerId: "guest-0002", game: 0 })).toEqual({ type: "sync", playerId: "guest-0002", game: 0 });
    expect(parseTubeEvent({ type: "rematch", playerId: "guest-0002", game: 2 })).toEqual({ type: "rematch", playerId: "guest-0002", game: 2 });
  });

  it("목록에 없는 단어의 claim 은 거절", () => {
    expect(parseTubeEvent({ type: "claim", playerId: "guest-0002", game: 2, word: "없는말말" })).toBeNull();
    expect(parseTubeEvent({ type: "claim", playerId: "guest-0002", game: 2, word: 3 })).toBeNull();
  });

  it("start / state 는 판 전체를 검증해서 받는다", () => {
    const snapshot = game();
    const start = parseTubeEvent(wire({ type: "start", playerId: "host-0001", game: 2, sentAt: 4_000, snapshot }));
    expect(start).toEqual({ type: "start", playerId: "host-0001", game: 2, sentAt: 4_000, snapshot });
    const state = parseTubeEvent(wire({ type: "state", playerId: "host-0001", game: 2, sentAt: 6_000, snapshot }));
    expect(state).toEqual({ type: "state", playerId: "host-0001", game: 2, sentAt: 6_000, snapshot });
  });

  it("보낸 사람이 그 판의 방장이 아니거나 판 번호가 다르면 거절", () => {
    const snapshot = game();
    expect(parseTubeEvent(wire({ type: "state", playerId: "guest-0002", game: 2, sentAt: 1, snapshot }))).toBeNull();
    expect(parseTubeEvent(wire({ type: "state", playerId: "host-0001", game: 3, sentAt: 1, snapshot }))).toBeNull();
  });

  it("이상한 값은 null", () => {
    for (const bad of [null, 1, "x", [], {}, { type: "claim" }, { type: "nope", playerId: "guest-0002", game: 1 }]) {
      expect(parseTubeEvent(bad)).toBeNull();
    }
    expect(parseTubeEvent({ type: "sync", playerId: "", game: 1 })).toBeNull();
    expect(parseTubeEvent({ type: "sync", playerId: "guest-0002", game: -1 })).toBeNull();
    expect(parseTubeEvent({ type: "sync", playerId: "guest-0002", game: 1.5 })).toBeNull();
  });
});

describe("parseTubeGame", () => {
  it("정상 판은 그대로", () => {
    const g = game();
    expect(parseTubeGame(wire(g))).toEqual(g);
  });

  it("인원은 2~4명", () => {
    const g = game();
    expect(parseTubeGame(wire({ ...g, players: g.players.slice(0, 1) }))).toBeNull();
    const many = [0, 1, 2, 3, 4].map((i) => ({ ...g.players[0], playerId: `p-000000${i}`, attackWord: null, healWord: null }));
    expect(parseTubeGame(wire({ ...g, players: many }))).toBeNull();
  });

  it("튜브 칸은 0~8 정수, 단어는 목록에 있는 것만", () => {
    const g = game();
    const withPlayer = (patch: Record<string, unknown>) => wire({ ...g, players: [{ ...g.players[0], ...patch }, g.players[1]] });
    expect(parseTubeGame(withPlayer({ tubes: 9 }))).toBeNull();
    expect(parseTubeGame(withPlayer({ tubes: -1 }))).toBeNull();
    expect(parseTubeGame(withPlayer({ tubes: 2.5 }))).toBeNull();
    expect(parseTubeGame(withPlayer({ attackWord: "<b>" }))).toBeNull();
    expect(parseTubeGame(withPlayer({ healWord: 1 }))).toBeNull();
  });

  it("떠 있는 단어가 겹치거나 같은 사람이 두 번 있으면 거절", () => {
    const g = game();
    const dupWord = wire({ ...g, players: [g.players[0], { ...g.players[1], attackWord: g.players[0].attackWord }] });
    expect(parseTubeGame(dupWord)).toBeNull();
    const dupPlayer = wire({ ...g, players: [g.players[0], { ...g.players[1], playerId: g.players[0].playerId }] });
    expect(parseTubeGame(dupPlayer)).toBeNull();
  });

  it("승자·마지막 일격은 이 판 참가자여야 한다", () => {
    const g = game();
    expect(parseTubeGame(wire({ ...g, winnerId: "nobody-01", endedAt: 1, endReason: "survival" }))).toBeNull();
    expect(parseTubeGame(wire({ ...g, lastBlow: { by: "host-0001", target: "nobody-01" } }))).toBeNull();
    expect(parseTubeGame(wire({ ...g, endReason: "whatever" }))).toBeNull();
  });

  it("이탈 표시(left)는 true 만 true, 없거나 이상하면 false", () => {
    const g = game();
    const withLeft = (left: unknown) => wire({ ...g, players: [{ ...g.players[0], left }, g.players[1]] });
    expect(parseTubeGame(withLeft(true))?.players[0].left).toBe(true);
    expect(parseTubeGame(withLeft("yes"))?.players[0].left).toBe(false);
    const { left: _drop, ...noLeft } = g.players[0];
    void _drop;
    expect(parseTubeGame(wire({ ...g, players: [noLeft, g.players[1]] }))?.players[0].left).toBe(false);
  });

  it("닉네임의 제어·서식 문자는 지우고, 모르는 캐릭터는 기본 캐릭터로", () => {
    const g = game();
    const parsed = parseTubeGame(wire({ ...g, players: [{ ...g.players[0], nickname: "방\u202e장", character: "zzz" }, g.players[1]] }));
    expect(parsed?.players[0].nickname).toBe("방장");
    expect(parsed?.players[0].character).toBe("mieum");
  });
});
