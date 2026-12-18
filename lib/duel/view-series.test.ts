import { describe, expect, it } from "vitest";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "./machine";
import { COUNTDOWN_MS, FINISH_GRACE_MS, RECONNECT_GRACE_MS, type DuelEvent, type PresenceMeta } from "./protocol";
import { BEST_OF, REMATCH_TIMEOUT_MS, ROUNDS_TO_WIN } from "./series";
import {
  lastRound,
  matchResultRow,
  rematchControl,
  roundBanner,
  roundNumber,
  scoreCaption,
  scoreSides,
  seriesHeadline,
  sentencesToAvoid,
} from "./view";

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "가나", ready: false, joinedAt: 100, round: 0, character: "ieung" };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "다라", ready: false, joinedAt: 200, round: 0 };

const run = (state: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, state);
const presence = (members: PresenceMeta[], now = 0): DuelAction => ({ type: "presence", members, now });
const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
const start = (round: number, sentenceId: number, startAt: number): DuelAction =>
  ev({ type: "start", playerId: A.playerId, round, sentenceId, startAt }, startAt - COUNTDOWN_MS);
const finish = (playerId: string, round: number, timeMs: number, now: number): DuelAction =>
  ev({ type: "finish", playerId, round, wpm: 310, accuracy: 94, timeMs }, now);

const firstRound = (me = A.playerId) => run(createDuelState(me), presence([A, B]), start(0, 3, 10_000), { type: "tick", now: 10_000 });
const winRound = (s: DuelState, winner: string, now: number) => {
  const loser = winner === A.playerId ? B.playerId : A.playerId;
  return run(s, finish(winner, s.round, 5000, now), finish(loser, s.round, 6000, now + 10));
};
const nextRound = (s: DuelState, sentenceId: number, startAt: number) =>
  run(s, start(s.round + 1, sentenceId, startAt), { type: "tick", now: startAt });

/** A 가 첫 판, B 가 둘째 판을 이기고 셋째 판이 진행 중 */
const oneAll = (me = A.playerId) => nextRound(winRound(nextRound(winRound(firstRound(me), A.playerId, 20_000), 4, 30_000), B.playerId, 35_000), 5, 40_000);

const seriesWonByA = (me = A.playerId) => {
  let s = winRound(firstRound(me), A.playerId, 20_000);
  for (let i = 1; i < ROUNDS_TO_WIN; i++) s = winRound(nextRound(s, 10 + i, 30_000 * i), A.playerId, 30_000 * i + 5000);
  return s;
};

describe("roundNumber / scoreSides (경기 중 점수)", () => {
  it("첫 판: 1라운드, 0 : 0, 나를 먼저", () => {
    const s = firstRound(B.playerId);
    expect(roundNumber(s)).toBe(1);
    expect(scoreSides(s)).toEqual([
      { playerId: B.playerId, name: "다라", isMe: true, wins: 0, marks: [], character: "mieum" },
      { playerId: A.playerId, name: "가나", isMe: false, wins: 0, marks: [], character: "ieung" },
    ]);
  });

  it("판 사이에는 방금 끝난 판 번호, 다음 판에서는 +1", () => {
    const between = winRound(firstRound(), A.playerId, 20_000);
    expect(roundNumber(between)).toBe(1);
    expect(roundNumber(nextRound(between, 4, 30_000))).toBe(2);
  });

  it("판마다 승·패·무 표시", () => {
    const s = oneAll();
    expect(roundNumber(s)).toBe(3);
    const [me, opp] = scoreSides(s);
    expect([me.wins, opp.wins]).toEqual([1, 1]);
    expect(me.marks).toEqual(["win", "lose"]);
    expect(opp.marks).toEqual(["lose", "win"]);
  });
});

describe("roundBanner (판 사이 화면)", () => {
  it("내가 이긴 판", () => {
    const b = roundBanner(winRound(firstRound(), A.playerId, 20_000));
    expect(b).toMatchObject({ number: 1, winnerId: A.playerId, headline: "1라운드는 내가 가져왔어요!" });
    expect(b?.next).toBe("곧 2라운드를 시작해요");
  });

  it("상대가 이긴 판은 상대 이름으로", () => {
    expect(roundBanner(winRound(firstRound(), B.playerId, 20_000))?.headline).toBe("1라운드는 다라 님이 가져갔어요");
  });

  it("비긴 판은 다시 한다고 알려 준다", () => {
    const s = run(firstRound(), finish(A.playerId, 0, 5000, 20_000), finish(B.playerId, 0, 5000, 20_000));
    expect(roundBanner(s)).toMatchObject({ winnerId: null, headline: "1라운드는 비겼어요", next: "점수 없이 한 판 더 해요" });
  });

  it("판 사이가 아니면 null", () => {
    expect(roundBanner(firstRound())).toBeNull();
    expect(roundBanner(seriesWonByA())).toBeNull();
  });
});

describe("seriesHeadline (시리즈 결과 제목)", () => {
  it("이김·짐은 점수와 함께", () => {
    expect(seriesHeadline(seriesWonByA())).toBe(`${ROUNDS_TO_WIN} : 0으로 이겼어요!`);
    expect(seriesHeadline(seriesWonByA(B.playerId))).toBe(`0 : ${ROUNDS_TO_WIN}으로 아쉽게 졌어요`);
  });

  it("부전승", () => {
    const s = run(winRound(firstRound(), A.playerId, 20_000), presence([A], 21_000), { type: "tick", now: 21_000 + RECONNECT_GRACE_MS });
    expect(seriesHeadline(s)).toBe("상대가 나갔어요 — 부전승이에요");
  });
});

describe("rematchControl (재대결 단계)", () => {
  const LAST = ROUNDS_TO_WIN - 1;
  const at = (s: DuelState) => rematchControl(s);

  it("처음: 다시 하기", () => {
    expect(at(seriesWonByA())).toEqual({ status: "idle", label: "다시 하기", disabled: false, action: "rematch", hint: `누르면 바로 ${BEST_OF}판을 다시 해요.` });
  });

  it("내가 누름: 기다리는 중", () => {
    expect(at(run(seriesWonByA(), ev({ type: "rematch", playerId: A.playerId, round: LAST }, 100))))
      .toMatchObject({ status: "waiting", label: "상대를 기다리는 중…", disabled: true });
  });

  it("상대가 누름: 상대가 원해요", () => {
    expect(at(run(seriesWonByA(), ev({ type: "rematch", playerId: B.playerId, round: LAST }))))
      .toMatchObject({ status: "opponentWants", label: "다시 하기 (상대가 원해요)", disabled: false, action: "rematch" });
  });

  it("둘 다 누름: 곧 시작", () => {
    const s = run(seriesWonByA(), ev({ type: "rematch", playerId: B.playerId, round: LAST }), ev({ type: "rematch", playerId: A.playerId, round: LAST }));
    expect(at(s)).toMatchObject({ status: "starting", disabled: true });
  });

  it("시간 초과: 대기실로", () => {
    const s = run(seriesWonByA(), ev({ type: "rematch", playerId: A.playerId, round: LAST }, 100), { type: "tick", now: 100 + REMATCH_TIMEOUT_MS });
    expect(at(s)).toMatchObject({ status: "timedOut", label: "대기실로", disabled: false, action: "lobby" });
  });

  it("상대가 나감: 기다리던 중이어도 바로 알림, 대기실로", () => {
    const s = run(seriesWonByA(), ev({ type: "rematch", playerId: A.playerId, round: LAST }), presence([A], 500));
    expect(at(s)).toEqual({ status: "opponentLeft", label: "대기실로", disabled: false, action: "lobby", hint: "상대가 방을 나갔어요." });
  });
});

describe("sentencesToAvoid (호스트가 문장을 고를 때 뺄 것)", () => {
  it("시리즈 안에서 쓴 문장 모두", () => {
    expect(sentencesToAvoid(winRound(firstRound(), A.playerId, 20_000))).toEqual([3]);
    expect(sentencesToAvoid(oneAll())).toEqual([3, 4, 5]);
  });

  it("재대결 때도 지난 시리즈 문장은 빼서 바로 겹치지 않게", () => {
    expect(sentencesToAvoid(seriesWonByA())).toEqual([3, ...Array.from({ length: ROUNDS_TO_WIN - 1 }, (_, i) => 11 + i)]);
  });

  it("대기실에서는 없음", () => {
    expect(sentencesToAvoid(createDuelState(A.playerId))).toEqual([]);
  });
});

describe("판마다 기록(시리즈 승리는 아직 저장하지 않음)", () => {
  it("판이 끝날 때마다 그 판의 행", () => {
    const one = winRound(firstRound(), A.playerId, 20_000);
    expect(lastRound(one)?.round).toBe(0);
    expect(matchResultRow(one, "K7P2QX", "가나")).toEqual({ room_code: "K7P2QX", nickname: "가나", wpm: 310, accuracy: 94, time_ms: 5000, won: true });
    const two = winRound(nextRound(one, 4, 30_000), B.playerId, 35_000);
    expect(lastRound(two)?.round).toBe(1);
    expect(matchResultRow(two, "K7P2QX", "가나")).toMatchObject({ time_ms: 6000, won: false });
  });

  it("판이 진행 중이면 기록할 판이 없다", () => {
    expect(lastRound(oneAll())).toBeNull();
    expect(matchResultRow(oneAll(), "K7P2QX", "가나")).toBeNull();
  });

  it("판 사이에 상대가 나가 시리즈가 끝나도 새 판 기록은 생기지 않는다", () => {
    const one = winRound(firstRound(), A.playerId, 20_000);
    const s = run(one, presence([A], 21_000), { type: "tick", now: 21_000 + RECONNECT_GRACE_MS });
    expect(lastRound(s)).toEqual(lastRound(one));
  });

  it("유예 뒤 마감된 판: 못 끝낸 나는 게스트 행 없음", () => {
    const s = run(firstRound(), finish(B.playerId, 0, 7000, 17_000), { type: "tick", now: 17_000 + FINISH_GRACE_MS });
    expect(lastRound(s)?.winnerId).toBe(B.playerId);
    expect(matchResultRow(s, "K7P2QX", "가나")).toBeNull();
  });
});

describe("scoreCaption (점수판 위 문구)", () => {
  it("경기 중엔 몇 라운드", () => {
    expect(scoreCaption(firstRound())).toBe("1라운드");
    expect(scoreCaption(oneAll())).toBe("3라운드");
  });
  it("판 사이엔 '최종' 이 아닌 지금 점수", () => {
    const between = winRound(firstRound(), A.playerId, 20_000);
    expect(between.phase).toBe("between");
    expect(scoreCaption(between)).toBe("지금 점수");
  });
  it("시리즈가 끝났을 때만 최종 점수", () => {
    const done = seriesWonByA();
    expect(done.phase).toBe("finished");
    expect(scoreCaption(done)).toBe("최종 점수");
  });
  it("대기실엔 문구 없음", () => {
    expect(scoreCaption(createDuelState(A.playerId))).toBe("");
  });
});
