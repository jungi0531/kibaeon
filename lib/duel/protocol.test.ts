import { describe, expect, it } from "vitest";
import { channelName, parseDuelEvent, parsePresenceMeta } from "./protocol";

describe("parsePresenceMeta", () => {
  it("정상 값 (Supabase presence_ref 같은 추가 필드는 버림)", () => {
    expect(
      parsePresenceMeta({ playerId: "abcd-1234", nickname: " 가나 ", ready: true, joinedAt: 1, round: 0, presence_ref: "x" }),
    ).toEqual({ playerId: "abcd-1234", nickname: "가나", ready: true, joinedAt: 1, round: 0 });
  });

  it("잘못된 값은 null", () => {
    expect(parsePresenceMeta(null)).toBeNull();
    expect(parsePresenceMeta({ playerId: "a", nickname: "", ready: true, joinedAt: 1, round: 0 })).toBeNull();
    expect(parsePresenceMeta({ playerId: "a", nickname: "가", ready: "y", joinedAt: 1, round: 0 })).toBeNull();
    expect(parsePresenceMeta({ playerId: "a", nickname: "가", ready: true, joinedAt: 1, round: -1 })).toBeNull();
  });
});

describe("parseDuelEvent", () => {
  it("각 이벤트 종류", () => {
    expect(parseDuelEvent({ type: "ready", playerId: "p", round: 0, ready: true })).toEqual({ type: "ready", playerId: "p", round: 0, ready: true });
    expect(parseDuelEvent({ type: "start", playerId: "p", round: 1, sentenceId: 3, startAt: 1700000000000 })).toMatchObject({ type: "start", sentenceId: 3 });
    expect(parseDuelEvent({ type: "progress", playerId: "p", round: 0, typedJamo: 5, correctJamo: 4, progress: 0.5 })).toMatchObject({ progress: 0.5 });
    expect(parseDuelEvent({ type: "finish", playerId: "p", round: 0, wpm: 320, accuracy: 97, timeMs: 12000 })).toMatchObject({ wpm: 320 });
    expect(parseDuelEvent({ type: "rematch", playerId: "p", round: 0 })).toEqual({ type: "rematch", playerId: "p", round: 0 });
  });

  it("범위를 벗어나거나 형식이 틀리면 null", () => {
    expect(parseDuelEvent({ type: "progress", playerId: "p", round: 0, typedJamo: 5, correctJamo: 4, progress: 2 })).toBeNull();
    expect(parseDuelEvent({ type: "finish", playerId: "p", round: 0, wpm: 300, accuracy: 101, timeMs: 1 })).toBeNull();
    expect(parseDuelEvent({ type: "start", playerId: "p", round: 0, sentenceId: 1.5, startAt: 1 })).toBeNull();
    expect(parseDuelEvent({ type: "hack", playerId: "p", round: 0 })).toBeNull();
    expect(parseDuelEvent({ type: "ready", playerId: "", round: 0, ready: true })).toBeNull();
    expect(parseDuelEvent("ready")).toBeNull();
  });

  it("채널 이름", () => {
    expect(channelName("K7P2QX")).toBe("room:K7P2QX");
  });
});
