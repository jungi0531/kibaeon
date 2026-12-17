import { describe, expect, it } from "vitest";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "./machine";
import { COUNTDOWN_MS, type DuelEvent, type PresenceMeta, type SlipEvent } from "./protocol";
import { ROUNDS_TO_WIN } from "./series";
import { SLIP_LABELS, mySlipEvent, slipCards } from "./view";
import type { Slip } from "./slips";

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "철수", ready: false, joinedAt: 100, round: 0 };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "철수", ready: false, joinedAt: 200, round: 0 };

const run = (state: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, state);
const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
const start = (round: number, startAt: number): DuelAction =>
  ev({ type: "start", playerId: A.playerId, round, sentenceId: 3 + round, startAt }, startAt - COUNTDOWN_MS);
const finish = (playerId: string, round: number, timeMs: number, now: number): DuelAction =>
  ev({ type: "finish", playerId, round, wpm: 300, accuracy: 95, timeMs }, now);
const winRound = (s: DuelState, now: number) => run(s, finish(A.playerId, s.round, 5000, now), finish(B.playerId, s.round, 6000, now + 10));

/** A 시점: A 가 이겨 시리즈가 끝남 */
const finished = () => {
  let s = run(createDuelState(A.playerId), { type: "presence", members: [A, B], now: 0 }, start(0, 10_000), { type: "tick", now: 10_000 });
  s = winRound(s, 20_000);
  for (let i = 1; i < ROUNDS_TO_WIN; i++) s = winRound(run(s, start(s.round + 1, 30_000 * i), { type: "tick", now: 30_000 * i }), 30_000 * i + 5000);
  return s;
};

const slipEv = (playerId: string, round: number): SlipEvent => ({ type: "slip", playerId, round, kind: "hanyeong", typed: "dkssud", expected: "안녕", converted: "안녕" });

describe("slipCards (결과 화면 오타 명장면)", () => {
  it("나 먼저, 같은 이름은 구분해 보인다", () => {
    const cards = slipCards(finished(), false);
    expect(cards.map((c) => [c.name, c.isMe])).toEqual([
      ["철수", true],
      ["철수(2)", false],
    ]);
  });

  it("아직 안 왔으면 기다리는 중", () => {
    expect(slipCards(finished(), false).map((c) => c.status)).toEqual(["pending", "pending"]);
  });

  it("마지막 판의 것이 오면 바로 보인다", () => {
    const s = finished();
    const cards = slipCards(run(s, ev(slipEv(B.playerId, s.round)), ev({ type: "slip", playerId: A.playerId, round: s.round, kind: "none" })), false);
    expect(cards[0]).toMatchObject({ status: "clean" });
    expect(cards[1]).toMatchObject({ status: "slip", slip: { kind: "hanyeong", typed: "dkssud", converted: "안녕", expected: "안녕" }, label: SLIP_LABELS.hanyeong });
  });

  it("예전 판의 것만 있으면 기다렸다가(시간이 지나면) 그것을 보인다", () => {
    const s = finished();
    const earlier = run(s, ev(slipEv(B.playerId, s.rounds[0].round)));
    expect(slipCards(earlier, false)[1].status).toBe("pending");
    expect(slipCards(earlier, true)[1].status).toBe("slip");
  });

  it("끝내 안 오면 깔끔했어요(옛 클라이언트), 나간 사람이면 남은 장면 없음", () => {
    expect(slipCards(finished(), true)[1].status).toBe("clean");
    const left = { ...finished(), forfeitBy: B.playerId };
    expect(slipCards(left, true)[1].status).toBe("gone");
  });

  it("종류별 이름", () => {
    expect(SLIP_LABELS).toEqual({ hanyeong: "한영키의 배신", word: "손가락이 미끄러진 순간", erased: "지우기 직전의 그 글자" });
  });
});

describe("mySlipEvent (판이 끝날 때 보낼 내 오타)", () => {
  const word = (typed: string, at: number): Slip => ({ kind: "word", typed, expected: "하세요", at });

  it("이번 시리즈 판들에서 하나 골라 방금 끝난 판 번호로", () => {
    const s = finished();
    const byRound = new Map<number, Slip[]>([
      [s.rounds[0].round, [word("하세", 1)]],
      [s.rounds[1].round, [word("하세여여", 2)]],
      [-5, [{ kind: "hanyeong", typed: "dk", expected: "안", converted: "아", at: 0 }]],
    ]);
    expect(mySlipEvent(s, byRound)).toEqual({ type: "slip", playerId: A.playerId, round: s.round, kind: "word", typed: "하세여여", expected: "하세요" });
  });

  it("없으면 none, 판이 안 끝났으면 null", () => {
    expect(mySlipEvent(finished(), new Map())).toMatchObject({ kind: "none" });
    expect(mySlipEvent(createDuelState("x"), new Map())).toBeNull();
  });
});
