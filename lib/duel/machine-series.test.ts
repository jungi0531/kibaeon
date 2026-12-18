import { describe, expect, it } from "vitest";
import {
  characterOf,
  createDuelState,
  duelReducer,
  hostStartDelay,
  hostStartRound,
  opponentAvailable,
  outcome,
  seriesOutcome,
  type DuelAction,
  type DuelState,
} from "./machine";
import { COUNTDOWN_MS, FINISH_GRACE_MS, RECONNECT_GRACE_MS, type DuelEvent, type PresenceMeta } from "./protocol";
import { BETWEEN_ROUNDS_MS, REMATCH_TIMEOUT_MS, ROUNDS_TO_WIN, roundWins } from "./series";

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "가나", ready: false, joinedAt: 100, round: 0, character: "siot" };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "다라", ready: false, joinedAt: 200, round: 0 };

const run = (state: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, state);
const presence = (members: PresenceMeta[], now = 0): DuelAction => ({ type: "presence", members, now });
const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
const tick = (now: number): DuelAction => ({ type: "tick", now });
const start = (round: number, sentenceId: number, startAt: number, by = A.playerId): DuelAction =>
  ev({ type: "start", playerId: by, round, sentenceId, startAt }, startAt - COUNTDOWN_MS);
const finish = (playerId: string, round: number, timeMs: number, now: number): DuelAction =>
  ev({ type: "finish", playerId, round, wpm: 300, accuracy: 95, timeMs }, now);
const rematch = (playerId: string, round: number, now = 0): DuelAction => ev({ type: "rematch", playerId, round }, now);

/** me 시점: 대기실에서 시작해 첫 판(round 0)이 진행 중 */
const firstRound = (me = A.playerId, startAt = 10_000) =>
  run(createDuelState(me), presence([A, B]), start(0, 3, startAt), tick(startAt));

/** 한 판을 winner 가 이기게 끝낸다(둘 다 완주) */
const winRound = (s: DuelState, winner: string, now: number): DuelState => {
  const loser = winner === A.playerId ? B.playerId : A.playerId;
  return run(s, finish(winner, s.round, 5000, now), finish(loser, s.round, 6000, now + 10));
};

/** 판 사이 → 다음 판 시작 → playing */
const nextRound = (s: DuelState, sentenceId: number, startAt: number): DuelState =>
  run(s, start(s.round + 1, sentenceId, startAt), tick(startAt));

/** A 가 연달아 이겨 시리즈가 끝난 상태 */
const seriesWonByA = (me = A.playerId) => {
  let s = winRound(firstRound(me), A.playerId, 20_000);
  for (let i = 1; i < ROUNDS_TO_WIN; i++) s = winRound(nextRound(s, 10 + i, 30_000 * i), A.playerId, 30_000 * i + 5000);
  return s;
};

describe("판이 끝나면", () => {
  it("시리즈가 안 끝났으면 판 사이 화면, 점수·판 기록이 남는다", () => {
    const s = winRound(firstRound(), A.playerId, 20_000);
    expect(s.phase).toBe("between");
    expect(s.round).toBe(0);
    expect(s.rounds).toEqual([
      {
        round: 0,
        sentenceId: 3,
        winnerId: A.playerId,
        byForfeit: false,
        results: {
          [A.playerId]: { wpm: 300, accuracy: 95, timeMs: 5000 },
          [B.playerId]: { wpm: 300, accuracy: 95, timeMs: 6000 },
        },
      },
    ]);
    expect(s.nextRoundAt).toBe(20_010 + BETWEEN_ROUNDS_MS);
    expect(outcome(s)).toMatchObject({ kind: "win", winnerId: A.playerId });
  });

  it("완주 유예가 끝나 판이 끝나도 같다", () => {
    const s = run(firstRound(), finish(B.playerId, 0, 7000, 17_000), tick(17_000 + FINISH_GRACE_MS));
    expect(s.phase).toBe("between");
    expect(roundWins(s.rounds, B.playerId)).toBe(1);
  });

  it(`먼저 ${ROUNDS_TO_WIN}판 이기면 시리즈 끝`, () => {
    const s = seriesWonByA();
    expect(s.phase).toBe("finished");
    expect(s.rounds).toHaveLength(ROUNDS_TO_WIN);
    expect(seriesOutcome(s)).toEqual({ kind: "win", winnerId: A.playerId, byForfeit: false });
  });

  it("한 판씩 나눠 가지면 마지막 판까지 간다", () => {
    let s = winRound(firstRound(), A.playerId, 20_000);
    for (let i = 1; i < ROUNDS_TO_WIN; i++) {
      s = winRound(nextRound(s, 3 + i, 30_000 * i), B.playerId, 30_000 * i + 5000);
      expect(s.phase).toBe("between");
      expect(seriesOutcome(s)).toEqual({ kind: "none" });
    }
    s = winRound(nextRound(s, 20, 100_000), B.playerId, 105_000);
    expect(s.phase).toBe("finished");
    expect(seriesOutcome(s)).toMatchObject({ winnerId: B.playerId });
  });

  it("비긴 판은 점수 없이 다시 한다", () => {
    let s = run(firstRound(), finish(A.playerId, 0, 5000, 20_000), finish(B.playerId, 0, 5000, 20_000));
    expect(s.phase).toBe("between");
    expect(s.rounds[0].winnerId).toBeNull();
    expect(roundWins(s.rounds, A.playerId) + roundWins(s.rounds, B.playerId)).toBe(0);
    s = winRound(nextRound(s, 4, 30_000), A.playerId, 35_000);
    expect(s.phase).toBe("between"); // 1:0, 무승부 포함 2판째
    expect(s.rounds.map((r) => r.winnerId)).toEqual([null, A.playerId]);
  });

  it("판이 끝난 뒤 늦게 온 기록은 보이지만 승자는 바뀌지 않는다", () => {
    const s = run(firstRound(), finish(A.playerId, 0, 12_000, 22_000), tick(40_000), finish(B.playerId, 0, 1000, 40_001));
    expect(s.results[B.playerId]).toBeDefined();
    expect(s.rounds[0].winnerId).toBe(A.playerId);
    expect(roundWins(s.rounds, B.playerId)).toBe(0);
  });
});

describe("다음 판 시작(호스트만)", () => {
  it("판 사이에는 호스트만 다음 판을 시작하고, 결과를 보여 준 뒤에 보낸다", () => {
    const asA = winRound(firstRound(A.playerId), A.playerId, 20_000);
    const asB = winRound(firstRound(B.playerId), A.playerId, 20_000);
    expect(hostStartRound(asA)).toBe(1);
    expect(hostStartRound(asB)).toBeNull();
    expect(hostStartDelay(asA, 20_010)).toBe(BETWEEN_ROUNDS_MS);
    expect(hostStartDelay(asA, 20_010 + BETWEEN_ROUNDS_MS + 500)).toBe(0);
  });

  it("다음 판 start 를 받으면 같은 명단으로 카운트다운, 점수는 그대로", () => {
    const s = run(winRound(firstRound(B.playerId), A.playerId, 20_000), start(1, 8, 25_000));
    expect(s).toMatchObject({ phase: "countdown", round: 1, sentenceId: 8, results: {}, progress: {}, nextRoundAt: null });
    expect(s.roster.map((r) => r.playerId)).toEqual([A.playerId, B.playerId]);
    expect(roundWins(s.rounds, A.playerId)).toBe(1);
  });

  it("호스트가 아닌 사람의 start, 번호가 맞지 않는 start 는 무시", () => {
    const base = winRound(firstRound(A.playerId), A.playerId, 20_000);
    expect(run(base, start(1, 8, 25_000, B.playerId)).phase).toBe("between");
    expect(run(base, start(0, 8, 25_000)).phase).toBe("between");
    expect(run(base, start(2, 8, 25_000)).phase).toBe("between");
  });

  it("같은 start 가 두 번 와도 처음 것 유지", () => {
    const s = run(winRound(firstRound(B.playerId), A.playerId, 20_000), start(1, 8, 25_000), start(1, 9, 25_500));
    expect(s.sentenceId).toBe(8);
  });

  it("내가 아직 완주 유예 중일 때 다음 판 start 가 오면 이 판을 닫고 시작한다", () => {
    // B 시점: A 가 끝냈고 B 는 아직 유예 중인데, A(호스트)는 이미 판 사이를 지나 다음 판을 보냈다
    const s = run(firstRound(B.playerId), finish(A.playerId, 0, 5000, 15_000), start(1, 8, 28_000));
    expect(s).toMatchObject({ phase: "countdown", round: 1, sentenceId: 8 });
    expect(s.rounds.map((r) => r.winnerId)).toEqual([A.playerId]);
  });

  it("그렇게 닫은 판으로 시리즈가 끝나면 start 는 무시", () => {
    let s = winRound(firstRound(B.playerId), A.playerId, 20_000);
    for (let i = 1; i < ROUNDS_TO_WIN - 1; i++) s = winRound(nextRound(s, 3 + i, 30_000 * i), A.playerId, 30_000 * i + 5000);
    const last = ROUNDS_TO_WIN - 1;
    s = run(nextRound(s, 10, 90_000), finish(A.playerId, last, 5000, 95_000), start(ROUNDS_TO_WIN, 19, 108_000));
    expect(s.phase).toBe("finished");
    expect(seriesOutcome(s)).toMatchObject({ winnerId: A.playerId });
  });

  it("지난 판의 progress·finish 는 무시", () => {
    const s = run(
      nextRound(winRound(firstRound(), A.playerId, 20_000), 4, 30_000),
      ev({ type: "progress", playerId: B.playerId, round: 0, typedJamo: 1, correctJamo: 1, progress: 0.1 }),
      finish(B.playerId, 0, 100, 30_100),
    );
    expect(s.progress).toEqual({});
    expect(s.results).toEqual({});
  });

  it("상대가 끊긴 동안에는 다음 판을 보내지 않는다", () => {
    const s = run(winRound(firstRound(), A.playerId, 20_000), presence([A], 20_100));
    expect(hostStartRound(s)).toBeNull();
  });

  it("문장은 시리즈 안에서 겹치지 않게 고를 수 있도록 쓴 문장을 기억한다", () => {
    const s = nextRound(winRound(firstRound(), A.playerId, 20_000), 4, 30_000);
    expect(s.rounds.map((r) => r.sentenceId)).toEqual([3]);
    expect(s.sentenceId).toBe(4);
  });
});

describe("시리즈 중 이탈", () => {
  it("판 사이에 나가 10초 안에 안 오면 시리즈 부전승(새 판 기록은 없음)", () => {
    let s = run(winRound(firstRound(), B.playerId, 20_000), presence([A], 21_000));
    expect(s.opponentGoneSince).toBe(21_000);
    s = run(s, tick(21_000 + RECONNECT_GRACE_MS - 1));
    expect(s.phase).toBe("between");
    s = run(s, tick(21_000 + RECONNECT_GRACE_MS));
    expect(s.phase).toBe("finished");
    expect(s.forfeitBy).toBe(B.playerId);
    expect(s.rounds).toHaveLength(1);
    expect(seriesOutcome(s)).toEqual({ kind: "win", winnerId: A.playerId, byForfeit: true });
  });

  it("판 사이에 10초 안에 같은 세션으로 돌아오면 계속", () => {
    const s = run(winRound(firstRound(), A.playerId, 20_000), presence([A], 21_000), presence([A, B], 22_000), tick(40_000));
    expect(s.phase).toBe("between");
    expect(s.opponentGoneSince).toBeNull();
  });

  it("판 사이에 새 세션으로 들어오면 바로 부전승", () => {
    const s = run(winRound(firstRound(), A.playerId, 20_000), presence([A, { ...B, joinedAt: 999 }], 21_000));
    expect(s.phase).toBe("finished");
    expect(seriesOutcome(s)).toMatchObject({ winnerId: A.playerId, byForfeit: true });
  });

  it("경기 중 나가면 상대가 앞서 있어도 시리즈 전체 부전승", () => {
    let s = winRound(firstRound(), B.playerId, 20_000);
    s = run(nextRound(s, 4, 30_000), presence([A], 31_000), tick(31_000 + RECONNECT_GRACE_MS));
    expect(s.phase).toBe("finished");
    expect(s.rounds.map((r) => [r.winnerId, r.byForfeit])).toEqual([
      [B.playerId, false],
      [A.playerId, true],
    ]);
    expect(seriesOutcome(s)).toEqual({ kind: "win", winnerId: A.playerId, byForfeit: true });
  });

  it("완주하고 나간 상대: 판은 기록대로, 그 뒤 판 사이에서 재접속 대기", () => {
    let s = run(firstRound(), finish(B.playerId, 0, 5000, 15_000), presence([A], 15_100), tick(15_000 + FINISH_GRACE_MS));
    expect(s.phase).toBe("between");
    expect(s.rounds[0].winnerId).toBe(B.playerId);
    expect(s.opponentGoneSince).toBe(15_000 + FINISH_GRACE_MS);
    s = run(s, tick(15_000 + FINISH_GRACE_MS + RECONNECT_GRACE_MS));
    expect(s.phase).toBe("finished");
    expect(seriesOutcome(s)).toMatchObject({ winnerId: A.playerId, byForfeit: true });
  });
});

describe("바로 재대결", () => {
  const LAST = ROUNDS_TO_WIN - 1;
  const NEXT = ROUNDS_TO_WIN;
  it("둘 다 누르면 호스트가 바로 새 시리즈를 시작한다(대기실을 거치지 않음)", () => {
    let s = run(seriesWonByA(), rematch(B.playerId, LAST, 100_000));
    expect(hostStartRound(s)).toBeNull();
    s = run(s, rematch(A.playerId, LAST, 100_100));
    expect(s.phase).toBe("finished");
    expect(hostStartRound(s)).toBe(NEXT);
    expect(hostStartDelay(s, 100_100)).toBe(0);
    s = run(s, start(NEXT, 20, 104_000));
    expect(s).toMatchObject({ phase: "countdown", round: NEXT, sentenceId: 20, rounds: [], rematchBy: [], rematchSince: null, forfeitBy: null });
    expect(s.roster.map((r) => r.playerId)).toEqual([A.playerId, B.playerId]);
  });

  it("상대(호스트 아님)도 start 를 받아 같이 들어간다", () => {
    const s = run(seriesWonByA(B.playerId), rematch(B.playerId, LAST), rematch(A.playerId, LAST), start(NEXT, 20, 104_000));
    expect(s).toMatchObject({ phase: "countdown", round: NEXT, rounds: [] });
  });

  it("둘 다 누르기 전의 start, 호스트가 아닌 사람의 start 는 무시", () => {
    const one = run(seriesWonByA(), rematch(A.playerId, LAST));
    expect(run(one, start(NEXT, 20, 104_000)).phase).toBe("finished");
    const both = run(seriesWonByA(), rematch(A.playerId, LAST), rematch(B.playerId, LAST));
    expect(run(both, start(NEXT, 20, 104_000, B.playerId)).phase).toBe("finished");
  });

  it("15초 동안 상대가 안 누르면 시간 초과", () => {
    let s = run(seriesWonByA(), rematch(A.playerId, LAST, 100_000));
    expect(s.rematchSince).toBe(100_000);
    s = run(s, tick(100_000 + REMATCH_TIMEOUT_MS - 1));
    expect(s.rematchTimedOut).toBe(false);
    s = run(s, tick(100_000 + REMATCH_TIMEOUT_MS));
    expect(s.rematchTimedOut).toBe(true);
    expect(s.phase).toBe("finished");
  });

  it("다시 하기를 안 눌렀으면 시간 초과도 없다", () => {
    expect(run(seriesWonByA(), tick(999_999)).rematchTimedOut).toBe(false);
  });

  it("기다리는 중 상대가 나가면 결과 화면에 남아 바로 알린다", () => {
    const s = run(seriesWonByA(), rematch(A.playerId, LAST, 100_000), presence([A], 100_500));
    expect(s.phase).toBe("finished");
    expect(opponentAvailable(s)).toBe(false);
    expect(hostStartRound(s)).toBeNull();
  });

  it("대기실로 가기: 라운드 +1, 시리즈 초기화", () => {
    const s = run(seriesWonByA(), rematch(A.playerId, LAST, 100_000), tick(200_000), { type: "toLobby" });
    expect(s).toMatchObject({ phase: "lobby", round: NEXT, rounds: [], roster: [], rematchBy: [], rematchSince: null, rematchTimedOut: false });
  });

  it("대기실로 가기는 결과 화면에서만", () => {
    expect(run(firstRound(), { type: "toLobby" }).phase).toBe("playing");
  });
});

describe("캐릭터", () => {
  it("presence 의 캐릭터를 쓰고, 없으면 기본 캐릭터", () => {
    const s = firstRound();
    expect(characterOf(s, A.playerId)).toBe("siot");
    expect(characterOf(s, B.playerId)).toBe("mieum");
  });

  it("상대가 나가도 명단에 남긴 캐릭터를 쓴다", () => {
    const s = run(firstRound(B.playerId), presence([B], 11_000));
    expect(characterOf(s, A.playerId)).toBe("siot");
  });
});
