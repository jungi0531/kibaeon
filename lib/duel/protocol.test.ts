import { describe, expect, it } from "vitest";
import { arrivalStamp, channelName, parseDuelEvent, parsePresenceMeta } from "./protocol";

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

describe("parsePresenceMeta: 캐릭터(선택)", () => {
  const base = { playerId: "abcd-1234", nickname: "가나", ready: false, joinedAt: 1, round: 0 };

  it("알려진 캐릭터 id 는 그대로", () => {
    expect(parsePresenceMeta({ ...base, character: "siot" })).toEqual({ ...base, character: "siot" });
  });

  it("없으면 필드도 없다(예전 클라이언트와 호환)", () => {
    expect(parsePresenceMeta(base)).toEqual(base);
    expect(parsePresenceMeta(base)).not.toHaveProperty("character");
  });

  it("모르는 값·다른 타입이면 캐릭터만 버리고 나머지는 받는다", () => {
    for (const character of ["dragon", "", 3, null, { id: "siot" }, "SIOT"]) {
      expect(parsePresenceMeta({ ...base, character })).toEqual(base);
    }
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

describe("arrivalStamp (입장 시각)", () => {
  it("다른 사람이 없으면 지금", () => {
    expect(arrivalStamp(1000, [])).toBe(1000);
  });

  it("먼저 있던 사람보다 항상 뒤(내 시계가 느려도)", () => {
    expect(arrivalStamp(1000, [{ joinedAt: 5000 }, { joinedAt: 3000 }])).toBe(5001);
  });

  it("내 시계가 더 늦으면 내 시계", () => {
    expect(arrivalStamp(9000, [{ joinedAt: 5000 }])).toBe(9000);
  });
});
