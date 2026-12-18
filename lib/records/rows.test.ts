import { describe, expect, it } from "vitest";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "@/lib/duel/machine";
import { FINISH_GRACE_MS, RECONNECT_GRACE_MS, type PresenceMeta } from "@/lib/duel/protocol";
import { duelRecordRow, duelRowToSave, practiceRecordRow, validateRecordInsert, type RecordInsert } from "./rows";

const USER = "6f1c8a52-3b0e-4d7a-9b8e-2a1f0c9d4e11";
const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "가나", ready: false, joinedAt: 100, round: 0 };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "다라", ready: false, joinedAt: 200, round: 0 };
const run = (s: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, s);
const presence = (members: PresenceMeta[], now = 0): DuelAction => ({ type: "presence", members, now });
const playing = () =>
  run(
    createDuelState(A.playerId),
    presence([A, B]),
    { type: "event", event: { type: "start", playerId: A.playerId, round: 0, sentenceId: 7, startAt: 3000 }, now: 0 },
    { type: "tick", now: 3000 },
  );
const fin = (playerId: string, timeMs: number, now = 10_000): DuelAction => ({
  type: "event",
  event: { type: "finish", playerId, round: 0, wpm: 320, accuracy: 96, timeMs },
  now,
});

describe("practiceRecordRow", () => {
  it("연습 결과 → 저장 행", () => {
    expect(
      practiceRecordRow({ userId: USER, nickname: "가나", sentenceId: 3, result: { wpm: 300, accuracy: 95, timeMs: 12_000 } }),
    ).toEqual({
      user_id: USER,
      mode: "practice",
      nickname: "가나",
      room_code: null,
      sentence_id: 3,
      wpm: 300,
      accuracy: 95,
      time_ms: 12_000,
      finished: true,
      outcome: null,
      by_forfeit: false,
      won: null,
    });
  });

  it("범위를 벗어난 결과(봇 수준 타수 등)는 저장하지 않는다", () => {
    expect(practiceRecordRow({ userId: USER, nickname: "가나", sentenceId: 3, result: { wpm: 9000, accuracy: 95, timeMs: 100 } })).toBeNull();
  });
});

describe("duelRecordRow", () => {
  it("승리", () => {
    const s = run(playing(), fin(A.playerId, 5000), fin(B.playerId, 6000));
    expect(duelRecordRow({ state: s, roomCode: "K7P2QX", nickname: "가나", userId: USER })).toMatchObject({
      user_id: USER,
      mode: "duel",
      room_code: "K7P2QX",
      sentence_id: 7,
      wpm: 320,
      accuracy: 96,
      time_ms: 5000,
      finished: true,
      outcome: "win",
      by_forfeit: false,
      won: true,
    });
  });

  it("패배", () => {
    const s = run(playing(), fin(A.playerId, 7000), fin(B.playerId, 6000));
    expect(duelRecordRow({ state: s, roomCode: "K7P2QX", nickname: "가나", userId: USER })).toMatchObject({ outcome: "lose", won: false });
  });

  it("무승부", () => {
    const s = run(playing(), fin(A.playerId, 6000), fin(B.playerId, 6000));
    expect(duelRecordRow({ state: s, roomCode: "K7P2QX", nickname: "가나", userId: USER })).toMatchObject({ outcome: "draw", won: false });
  });

  it("못 끝내고 진 경기도 패배로 남긴다(타수·정확도·시간 없음)", () => {
    const s = run(playing(), fin(B.playerId, 6000), { type: "tick", now: 10_000 + FINISH_GRACE_MS });
    expect(duelRecordRow({ state: s, roomCode: "K7P2QX", nickname: "가나", userId: USER })).toMatchObject({
      outcome: "lose",
      finished: false,
      wpm: null,
      accuracy: null,
      time_ms: null,
      won: false,
    });
  });

  it("부전승", () => {
    const s = run(playing(), presence([A], 4000), { type: "tick", now: 4000 + RECONNECT_GRACE_MS });
    expect(duelRecordRow({ state: s, roomCode: "K7P2QX", nickname: "가나", userId: USER })).toMatchObject({
      outcome: "win",
      by_forfeit: true,
      finished: false,
      won: true,
    });
  });

  it("경기 중이면 null", () => {
    expect(duelRecordRow({ state: playing(), roomCode: "K7P2QX", nickname: "가나", userId: USER })).toBeNull();
  });

  it("시리즈의 판마다 그 판의 행(문장·승패), 다음 판이 진행 중이면 null", () => {
    const one = run(playing(), fin(A.playerId, 5000), fin(B.playerId, 6000));
    expect(one.phase).toBe("between");
    const second = run(
      one,
      { type: "event", event: { type: "start", playerId: A.playerId, round: 1, sentenceId: 9, startAt: 30_000 }, now: 27_000 },
      { type: "tick", now: 30_000 },
    );
    expect(duelRecordRow({ state: second, roomCode: "K7P2QX", nickname: "가나", userId: USER })).toBeNull();
    const done = run(
      second,
      { type: "event", event: { type: "finish", playerId: B.playerId, round: 1, wpm: 330, accuracy: 97, timeMs: 4000 }, now: 34_000 },
      { type: "event", event: { type: "finish", playerId: A.playerId, round: 1, wpm: 300, accuracy: 90, timeMs: 4500 }, now: 34_500 },
    );
    expect(duelRecordRow({ state: done, roomCode: "K7P2QX", nickname: "가나", userId: USER })).toMatchObject({
      sentence_id: 9,
      time_ms: 4500,
      outcome: "lose",
      won: false,
    });
  });
});

describe("validateRecordInsert", () => {
  const ok: RecordInsert = {
    user_id: USER,
    mode: "practice",
    nickname: "가나",
    room_code: null,
    sentence_id: 1,
    wpm: 0,
    accuracy: 100,
    time_ms: 0,
    finished: true,
    outcome: null,
    by_forfeit: false,
    won: null,
  };

  it("정상 행", () => {
    expect(validateRecordInsert(ok)).toEqual(ok);
  });

  it("경계값", () => {
    expect(validateRecordInsert({ ...ok, wpm: 1200, time_ms: 3_600_000, accuracy: 0 })).not.toBeNull();
    expect(validateRecordInsert({ ...ok, wpm: 1201, time_ms: 3000 })).toBeNull();
    expect(validateRecordInsert({ ...ok, accuracy: 101 })).toBeNull();
    expect(validateRecordInsert({ ...ok, time_ms: -1 })).toBeNull();
    expect(validateRecordInsert({ ...ok, wpm: 1.5 })).toBeNull();
  });

  it("user_id 는 uuid", () => {
    expect(validateRecordInsert({ ...ok, user_id: "nope" })).toBeNull();
  });

  it("닉네임 규칙", () => {
    expect(validateRecordInsert({ ...ok, nickname: "" })).toBeNull();
    expect(validateRecordInsert({ ...ok, nickname: "가".repeat(13) })).toBeNull();
  });

  it("모드별 모양: 연습은 방·결과 없음, 대결은 방 코드와 결과 필수", () => {
    expect(validateRecordInsert({ ...ok, room_code: "K7P2QX" })).toBeNull();
    expect(validateRecordInsert({ ...ok, outcome: "win" })).toBeNull();
    expect(validateRecordInsert({ ...ok, finished: false, wpm: null, accuracy: null, time_ms: null })).toBeNull();
    const duel: RecordInsert = { ...ok, mode: "duel", room_code: "K7P2QX", outcome: "win", won: true };
    expect(validateRecordInsert(duel)).toEqual(duel);
    expect(validateRecordInsert({ ...duel, room_code: null })).toBeNull();
    expect(validateRecordInsert({ ...duel, room_code: "bad" })).toBeNull();
    expect(validateRecordInsert({ ...duel, outcome: null })).toBeNull();
    expect(validateRecordInsert({ ...duel, won: false })).toBeNull(); // outcome 과 won 이 어긋남
  });

  it("완주 여부와 수치가 맞아야 한다", () => {
    const duel: RecordInsert = { ...ok, mode: "duel", room_code: "K7P2QX", outcome: "lose", won: false };
    expect(validateRecordInsert({ ...duel, finished: false, wpm: null, accuracy: null, time_ms: null })).not.toBeNull();
    expect(validateRecordInsert({ ...duel, finished: false })).toBeNull();
    expect(validateRecordInsert({ ...duel, finished: true, wpm: null })).toBeNull();
  });

  it("모르는 키는 버리고 알려진 컬럼만 돌려준다(insert 오류 방지)", () => {
    const out = validateRecordInsert({ ...ok, extra: "x", id: 5 });
    expect(out).toEqual(ok);
    expect(Object.keys(out ?? {}).sort()).toEqual(Object.keys(ok).sort());
  });

  it("객체가 아니면 null", () => {
    expect(validateRecordInsert(null)).toBeNull();
    expect(validateRecordInsert("row")).toBeNull();
  });
});

describe("duelRowToSave (누구의 기록으로 저장할지)", () => {
  const finished = () => run(playing(), fin(A.playerId, 5000), fin(B.playerId, 6000));
  const member = { status: "signedIn", userId: USER, nickname: "가나", preview: false, profileKnown: true } as const;

  it("로그인: 회원 기록(user_id 포함)", () => {
    const out = duelRowToSave({ state: finished(), roomCode: "K7P2QX", nickname: "가나", auth: member });
    expect(out?.kind).toBe("member");
    expect(out?.row).toMatchObject({ user_id: USER, outcome: "win" });
  });

  it("비로그인·데모: 예전처럼 게스트 기록(완주했을 때만)", () => {
    for (const auth of [{ status: "signedOut" }, { status: "disabled" }, { status: "loading" }] as const) {
      const out = duelRowToSave({ state: finished(), roomCode: "K7P2QX", nickname: "가나", auth });
      expect(out).toEqual({
        kind: "guest",
        row: { room_code: "K7P2QX", nickname: "가나", wpm: 320, accuracy: 96, time_ms: 5000, won: true },
      });
    }
  });

  it("미리보기 로그인은 저장하지 않는다", () => {
    expect(duelRowToSave({ state: finished(), roomCode: "K7P2QX", nickname: "가나", auth: { ...member, preview: true } })).toBeNull();
  });

  it("로그인했지만 닉네임을 안 정했으면 회원 기록도 게스트 기록도 저장하지 않는다", () => {
    expect(duelRowToSave({ state: finished(), roomCode: "K7P2QX", nickname: "가나", auth: { ...member, nickname: null } })).toBeNull();
  });

  it("경기 중이면 아무것도 저장하지 않는다", () => {
    expect(duelRowToSave({ state: playing(), roomCode: "K7P2QX", nickname: "가나", auth: member })).toBeNull();
    expect(duelRowToSave({ state: playing(), roomCode: "K7P2QX", nickname: "가나", auth: { status: "signedOut" } })).toBeNull();
  });
});

describe("비현실적인 결과는 저장하지 않는다", () => {
  it("1400타/분(2.2초) 연습 결과는 저장 행을 만들지 않는다", () => {
    expect(practiceRecordRow({ userId: USER, nickname: "가나", sentenceId: 34, result: { wpm: 1400, accuracy: 100, timeMs: 2186 } })).toBeNull();
  });
  it("1초보다 짧은 기록은 저장하지 않는다", () => {
    expect(practiceRecordRow({ userId: USER, nickname: "가나", sentenceId: 3, result: { wpm: 500, accuracy: 100, timeMs: 800 } })).toBeNull();
  });
  it("빠른 정상 기록(800타/분)은 저장한다", () => {
    expect(practiceRecordRow({ userId: USER, nickname: "가나", sentenceId: 3, result: { wpm: 800, accuracy: 100, timeMs: 4000 } })).not.toBeNull();
  });
});
