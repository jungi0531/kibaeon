import { describe, expect, it } from "vitest";
import { parseQuizEvent, quizChannelName } from "./protocol";

describe("퀴즈 프로토콜 직렬화·검증", () => {
  it("채널 이름은 quiz:{code} 형식", () => {
    expect(quizChannelName("AB12CD")).toBe("quiz:AB12CD");
  });

  it("유효한 guess·wrong·rematch·sync 이벤트를 파싱한다", () => {
    expect(parseQuizEvent({ type: "guess", playerId: "p1", game: 1, questionIndex: 0, text: "고진감래" })).toEqual({
      type: "guess",
      playerId: "p1",
      game: 1,
      questionIndex: 0,
      text: "고진감래",
    });
    expect(parseQuizEvent({ type: "wrong", playerId: "p1", game: 1, questionIndex: 0, byId: "p2", text: "오답", at: 1000 })).toEqual({
      type: "wrong",
      playerId: "p1",
      game: 1,
      questionIndex: 0,
      byId: "p2",
      text: "오답",
      at: 1000,
    });
    expect(parseQuizEvent({ type: "rematch", playerId: "p2", game: 1, mode: "missed" })).toEqual({
      type: "rematch",
      playerId: "p2",
      game: 1,
      mode: "missed",
    });
    expect(parseQuizEvent({ type: "sync", playerId: "p2" })).toEqual({ type: "sync", playerId: "p2" });
  });

  it("손상되거나 알 수 없는 이벤트는 null 반환", () => {
    expect(parseQuizEvent(null)).toBeNull();
    expect(parseQuizEvent({ type: "unknown", playerId: "p1" })).toBeNull();
    expect(parseQuizEvent({ type: "guess", playerId: "p1", game: -1, questionIndex: 0, text: "a" })).toBeNull();
    expect(parseQuizEvent({ type: "guess", playerId: "", game: 1, questionIndex: 0, text: "a" })).toBeNull();
  });
});

import { createQuizGame } from "./engine";

describe("start/state 왕복 파싱", () => {
  const game = createQuizGame({
    game: 1_700_000_000_000,
    hostId: "p1",
    roster: [
      { id: "p1", nickname: "준기", character: "mieum" },
      { id: "p2", nickname: "민수", character: "ieung" },
    ],
    questions: [{ index: 0, word: "고진감래", meaning: "고생 끝에 즐거움이 찾아옴" }],
    now: 1_000,
  });

  it("start·state 이벤트를 JSON 왕복 후 그대로 복원한다", () => {
    for (const type of ["start", "state"] as const) {
      const event = { type, playerId: "p1", game, sentAt: 1_234 };
      expect(parseQuizEvent(JSON.parse(JSON.stringify(event)))).toEqual(event);
    }
  });

  it("sentAt 이 없는 구버전 이벤트도 받되 sentAt 은 비운다", () => {
    expect(parseQuizEvent({ type: "state", playerId: "p1", game })).toEqual({ type: "state", playerId: "p1", game });
  });

  it("sentAt 이 숫자가 아니거나 game 이 손상되면 버린다", () => {
    expect(parseQuizEvent({ type: "state", playerId: "p1", game, sentAt: "x" })).toBeNull();
    expect(parseQuizEvent({ type: "state", playerId: "p1", game: { ...game, players: [{ id: "p1" }] }, sentAt: 1 })).toBeNull();
  });

  it("settings 이벤트는 유효한 문제 수 프리셋만 받는다", () => {
    expect(parseQuizEvent({ type: "settings", playerId: "p1", count: 20 })).toEqual({ type: "settings", playerId: "p1", count: 20 });
    expect(parseQuizEvent({ type: "settings", playerId: "p1", count: 15 })).toBeNull();
  });
});

describe("팩·한자·음훈 직렬화", () => {
  const base = createQuizGame({
    game: 1_700_000_000_000,
    hostId: "p1",
    roster: [{ id: "p1", nickname: "준기", character: "mieum" }],
    questions: [{ index: 0, word: "일석이조", meaning: "한 가지 일을 하여 두 가지 이익을 함께 얻음" }],
    now: 1_000,
    pack: "kbs",
  });
  const withRecord = {
    ...base,
    phase: "reveal" as const,
    revealStartedAt: 25_000,
    revealDurationMs: 0,
    records: [
      {
        index: 0,
        word: "일석이조",
        meaning: "한 가지 일을 하여 두 가지 이익을 함께 얻음",
        hanja: "一石二鳥",
        eumhun: base.questions[0].eumhun,
        solvedBy: "p1",
        points: 3 as const,
        elapsedMs: 2_000,
        solvedAt: 6_000,
      },
    ],
  };

  it("팩·한자·음훈·3점 기록이 JSON 왕복 후 그대로다", () => {
    const event = { type: "state" as const, playerId: "p1", game: withRecord, sentAt: 1 };
    const parsed = parseQuizEvent(JSON.parse(JSON.stringify(event)));
    expect(parsed).toEqual(event);
  });

  it("팩이 없는 구버전 판은 전체로, 한자·음훈이 없는 문제·기록은 단어로 찾아 채운다", () => {
    const legacy = JSON.parse(JSON.stringify(withRecord)) as Record<string, unknown>;
    delete legacy.pack;
    legacy.questions = [{ index: 0, word: "일석이조", meaning: "m" }];
    legacy.records = [{ index: 0, word: "일석이조", meaning: "m", solvedBy: null, points: 0, elapsedMs: null, solvedAt: null }];
    const parsed = parseQuizEvent({ type: "state", playerId: "p1", game: legacy });
    if (!parsed || parsed.type !== "state") throw new Error("파싱되어야 함");
    expect(parsed.game.pack).toBe("all");
    expect(parsed.game.questions[0].hanja).toBe("一石二鳥");
    expect(parsed.game.questions[0].eumhun?.[1]).toEqual({ hun: "돌", eum: "석" });
    expect(parsed.game.records[0].hanja).toBe("一石二鳥");
  });

  it("목록에 없는 단어는 한자 빈 값·음훈 없음으로 받는다", () => {
    const legacy = JSON.parse(JSON.stringify(withRecord)) as Record<string, unknown>;
    legacy.questions = [{ index: 0, word: "가나다라", meaning: "m" }];
    const parsed = parseQuizEvent({ type: "state", playerId: "p1", game: legacy });
    if (!parsed || parsed.type !== "state") throw new Error("파싱되어야 함");
    expect(parsed.game.questions[0]).toMatchObject({ hanja: "", eumhun: null });
  });

  it("모르는 팩은 기본 팩으로, 음훈 모양이 틀리면 단어로 대신하고, 4점 기록은 버린다", () => {
    const unknownPack = parseQuizEvent({ type: "state", playerId: "p1", game: { ...withRecord, pack: "zzz" } });
    if (!unknownPack || unknownPack.type !== "state") throw new Error("파싱되어야 함");
    expect(unknownPack.game.pack).toBe("all");
    const badPoints = { ...withRecord, records: [{ ...withRecord.records[0], points: 4 }] };
    expect(parseQuizEvent({ type: "state", playerId: "p1", game: badPoints })).toBeNull();
    const badEumhun = { ...withRecord, questions: [{ ...withRecord.questions[0], eumhun: [{ hun: 1 }] }] };
    const parsed = parseQuizEvent({ type: "state", playerId: "p1", game: badEumhun });
    if (!parsed || parsed.type !== "state") throw new Error("파싱되어야 함");
    expect(parsed.game.questions[0].eumhun?.[0]).toEqual({ hun: "한", eum: "일" });
  });

  it("settings 는 팩을 선택적으로 싣는다", () => {
    expect(parseQuizEvent({ type: "settings", playerId: "p1", count: 10, pack: "basic" })).toEqual({
      type: "settings",
      playerId: "p1",
      count: 10,
      pack: "basic",
    });
    expect(parseQuizEvent({ type: "settings", playerId: "p1", count: 10 })).toEqual({ type: "settings", playerId: "p1", count: 10 });
    expect(parseQuizEvent({ type: "settings", playerId: "p1", count: 10, pack: "zz" })).toBeNull();
  });
});
