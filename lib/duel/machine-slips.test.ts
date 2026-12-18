import { describe, expect, it } from "vitest";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "./machine";
import { COUNTDOWN_MS, type DuelEvent, type PresenceMeta, type SlipEvent } from "./protocol";
import { ROUNDS_TO_WIN } from "./series";

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "가나", ready: false, joinedAt: 100, round: 0 };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "다라", ready: false, joinedAt: 200, round: 0 };
const C: PresenceMeta = { playerId: "cccc-3333", nickname: "구경", ready: false, joinedAt: 300, round: 0 };

const run = (state: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, state);
const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
const start = (round: number, startAt: number): DuelAction =>
  ev({ type: "start", playerId: A.playerId, round, sentenceId: 3 + round, startAt }, startAt - COUNTDOWN_MS);
const finish = (playerId: string, round: number, timeMs: number, now: number): DuelAction =>
  ev({ type: "finish", playerId, round, wpm: 300, accuracy: 95, timeMs }, now);
const word = (playerId: string, round: number, typed = "하세여"): SlipEvent => ({
  type: "slip",
  playerId,
  round,
  kind: "word",
  typed,
  expected: "하세요",
});
const none = (playerId: string, round: number): SlipEvent => ({ type: "slip", playerId, round, kind: "none" });

/** B 시점: 첫 판 진행 중 */
const playing = () =>
  run(createDuelState(B.playerId), { type: "presence", members: [A, B, C], now: 0 }, start(0, 10_000), { type: "tick", now: 10_000 });
const winRound = (s: DuelState, now: number) => run(s, finish(A.playerId, s.round, 5000, now), finish(B.playerId, s.round, 6000, now + 10));
/** A 가 이겨 시리즈가 끝남 */
const finished = () => {
  let s = winRound(playing(), 20_000);
  for (let i = 1; i < ROUNDS_TO_WIN; i++) s = winRound(run(s, start(s.round + 1, 30_000 * i), { type: "tick", now: 30_000 * i }), 30_000 * i + 5000);
  return s;
};

describe("오타 명장면 이벤트(slip)", () => {
  it("처음엔 비어 있다", () => {
    expect(createDuelState("x").slips).toEqual({});
  });

  it("판 사이에 받은 상대 오타를 사람별로 기억한다(내 것도)", () => {
    const s = run(winRound(playing(), 20_000), ev(word(A.playerId, 0)), ev(none(B.playerId, 0)));
    expect(s.slips).toEqual({
      [A.playerId]: { round: 0, slip: { kind: "word", typed: "하세여", expected: "하세요" } },
      [B.playerId]: { round: 0, slip: { kind: "none" } },
    });
  });

  it("상대가 판을 먼저 닫아 내가 아직 이 판 중일 때 와도 받는다", () => {
    const s = run(playing(), ev(word(A.playerId, 0)));
    expect(s.slips[A.playerId]?.round).toBe(0);
  });

  it("더 나중 판의 것으로 바꾸고, 늦게 온 예전 판 것은 무시", () => {
    let s = winRound(playing(), 20_000);
    s = run(s, start(1, 30_000), { type: "tick", now: 30_000 }, ev(word(A.playerId, 1, "새것")), ev(word(A.playerId, 0, "옛것")));
    expect(s.slips[A.playerId]?.slip).toMatchObject({ typed: "새것" });
  });

  it("아직 안 끝난 판 번호(미래)·명단 밖 사람·대기실에서는 무시", () => {
    expect(run(playing(), ev(word(A.playerId, 5))).slips).toEqual({});
    expect(run(playing(), ev(word(C.playerId, 0))).slips).toEqual({});
    const lobby = run(createDuelState(B.playerId), { type: "presence", members: [A, B], now: 0 });
    expect(run(lobby, ev(word(A.playerId, 0))).slips).toEqual({});
  });

  it("시리즈 결과 화면에서도 받는다", () => {
    const s = finished();
    expect(s.phase).toBe("finished");
    expect(run(s, ev(word(A.playerId, s.round))).slips[A.playerId]).toBeDefined();
  });

  it("다시 하기로 새 시리즈가 시작되면 비우고, 지난 시리즈의 늦은 것은 받지 않는다", () => {
    let s = run(finished(), ev(word(A.playerId, 1)));
    const last = s.round;
    s = run(s, ev({ type: "rematch", playerId: A.playerId, round: last }), ev({ type: "rematch", playerId: B.playerId, round: last }), start(last + 1, 90_000));
    expect(s.phase).toBe("countdown");
    expect(s.slips).toEqual({});
    expect(run(s, ev(word(A.playerId, last))).slips).toEqual({});
  });

  it("대기실로 돌아가도 비운다", () => {
    const s = run(finished(), ev(word(A.playerId, 1)), { type: "toLobby" });
    expect(s.slips).toEqual({});
  });
});
