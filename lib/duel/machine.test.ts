import { describe, expect, it } from "vitest";
import {
  countdownSeconds,
  createDuelState,
  duelReducer,
  hostId,
  isOpponentReady,
  localStartAt,
  opponentAvailable,
  outcome,
  participants,
  roomStatus,
  shouldHostStart,
  sortMembers,
  type DuelAction,
  type DuelState,
} from "./machine";
import { COUNTDOWN_MS, FINISH_GRACE_MS, RECONNECT_GRACE_MS, type DuelEvent, type PresenceMeta } from "./protocol";
import { ROUNDS_TO_WIN } from "./series";

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "가나", ready: false, joinedAt: 100, round: 0 };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "다라", ready: false, joinedAt: 200, round: 0 };
const C: PresenceMeta = { playerId: "cccc-3333", nickname: "마바", ready: false, joinedAt: 300, round: 0 };

const run = (state: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, state);
const presence = (members: PresenceMeta[], now = 0): DuelAction => ({ type: "presence", members, now });
const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
const tick = (now: number): DuelAction => ({ type: "tick", now });

/** A(호스트) 시점에서 둘 다 준비 후 시작 → playing 까지 */
const playingAsA = (startAt = 10_000) =>
  run(
    createDuelState(A.playerId),
    presence([A, { ...B, ready: true }]),
    { type: "setReady", ready: true },
    ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 3, startAt }, startAt - COUNTDOWN_MS),
    tick(startAt),
  );

const finish = (playerId: string, timeMs: number, now: number, round = 0): DuelAction =>
  ev({ type: "finish", playerId, round, wpm: 300, accuracy: 95, timeMs }, now);

/** 시리즈 마지막 판 번호(A 가 내리 이길 때) */
const LAST = ROUNDS_TO_WIN - 1;

/** me 시점: A 가 내리 이겨 시리즈가 끝난 결과 화면 */
const finishedSeries = (me = A.playerId) => {
  let s = run(
    createDuelState(me),
    presence([A, B]),
    ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 3, startAt: 10_000 }, 7_000),
    tick(10_000),
  );
  for (let r = 0; r <= LAST; r++) {
    if (r > 0) s = run(s, ev({ type: "start", playerId: A.playerId, round: r, sentenceId: 3 + r, startAt: r * 30_000 }, r * 30_000 - COUNTDOWN_MS), tick(r * 30_000));
    s = run(s, finish(A.playerId, 12_000, r * 30_000 + 12_000, r), finish(B.playerId, 13_000, r * 30_000 + 13_000, r));
  }
  return s;
};

describe("정원과 입장", () => {
  it("presence 에 내가 보이기 전엔 connecting", () => {
    expect(roomStatus(run(createDuelState(A.playerId), presence([B])))).toBe("connecting");
  });

  it("먼저 들어온 두 명만 참가자, 세 번째는 full", () => {
    const asC = run(createDuelState(C.playerId), presence([C, B, A]));
    expect(roomStatus(asC)).toBe("full");
    expect(participants(asC).map((p) => p.playerId)).toEqual([A.playerId, B.playerId]);
    expect(roomStatus(run(createDuelState(B.playerId), presence([A, B, C])))).toBe("joined");
  });

  it("세 번째가 나가면 다시 두 명", () => {
    const s = run(createDuelState(A.playerId), presence([A, B, C]), presence([A, B]));
    expect(participants(s)).toHaveLength(2);
  });

  it("joinedAt 이 같으면 playerId 순, 같은 playerId 는 하나로", () => {
    const sorted = sortMembers([{ ...B, joinedAt: 100 }, A, { ...A, joinedAt: 500 }]);
    expect(sorted.map((m) => [m.playerId, m.joinedAt])).toEqual([
      [A.playerId, 100],
      [B.playerId, 100],
    ]);
  });

  it("경기 중엔 세 번째가 먼저 들어온 것처럼 보여도 명단은 고정", () => {
    const s = run(playingAsA(), presence([{ ...C, joinedAt: 1 }, A, B]));
    expect(participants(s).map((p) => p.playerId)).toEqual([A.playerId, B.playerId]);
    expect(roomStatus(s)).toBe("joined");
  });
});

describe("호스트", () => {
  it("먼저 들어온 사람이 호스트", () => {
    expect(hostId(run(createDuelState(B.playerId), presence([B, A])))).toBe(A.playerId);
  });

  it("호스트가 나가면 남은 사람이 호스트가 된다", () => {
    const s = run(createDuelState(B.playerId), presence([A, B]), presence([B]));
    expect(hostId(s)).toBe(B.playerId);
  });

  it("호스트만, 둘 다 준비했을 때만 start 를 보낸다", () => {
    const asA = run(createDuelState(A.playerId), presence([A, B]), { type: "setReady", ready: true });
    expect(shouldHostStart(asA)).toBe(false);
    expect(shouldHostStart(run(asA, presence([A, { ...B, ready: true }])))).toBe(true);
    const asB = run(createDuelState(B.playerId), presence([{ ...A, ready: true }, B]), { type: "setReady", ready: true });
    expect(shouldHostStart(asB)).toBe(false);
  });

  it("혼자서는 시작하지 않는다", () => {
    const s = run(createDuelState(A.playerId), presence([A]), { type: "setReady", ready: true });
    expect(shouldHostStart(s)).toBe(false);
  });

  it("ready 이벤트로도 상대 준비 상태가 바로 반영된다", () => {
    const s = run(createDuelState(A.playerId), presence([A, B]), ev({ type: "ready", playerId: B.playerId, round: 0, ready: true }));
    expect(isOpponentReady(s)).toBe(true);
  });
});

describe("시작과 카운트다운", () => {
  it("start → countdown(3·2·1) → playing", () => {
    let s = run(
      createDuelState(A.playerId),
      presence([A, B]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 5, startAt: 4000 }, 1000),
    );
    expect(s.phase).toBe("countdown");
    expect(s.sentenceId).toBe(5);
    expect(s.roster.map((r) => r.playerId)).toEqual([A.playerId, B.playerId]);
    expect(countdownSeconds(s, 1000)).toBe(3);
    expect(countdownSeconds(s, 2500)).toBe(2);
    expect(countdownSeconds(s, 3999)).toBe(1);
    s = run(s, tick(3999));
    expect(s.phase).toBe("countdown");
    s = run(s, tick(4000));
    expect(s.phase).toBe("playing");
  });

  it("원격 start 의 시작 시각은 내 시계 기준 2~3초 뒤로 보정", () => {
    expect(localStartAt(10_000 + COUNTDOWN_MS - 100, 10_000)).toBe(10_000 + COUNTDOWN_MS - 100);
    expect(localStartAt(0, 10_000)).toBe(10_000 + COUNTDOWN_MS - 1000); // 상대 시계가 많이 느림
    expect(localStartAt(99_999, 10_000)).toBe(10_000 + COUNTDOWN_MS); // 상대 시계가 많이 빠름
  });

  it("모르는 사람·다른 라운드의 start 는 무시", () => {
    const base = run(createDuelState(A.playerId), presence([A, B]));
    expect(run(base, ev({ type: "start", playerId: C.playerId, round: 0, sentenceId: 1, startAt: 1 })).phase).toBe("lobby");
    expect(run(base, ev({ type: "start", playerId: B.playerId, round: 1, sentenceId: 1, startAt: 1 })).phase).toBe("lobby");
  });

  it("상대가 없으면 start 를 받아도 시작하지 않는다", () => {
    const s = run(createDuelState(A.playerId), presence([A]), ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 1 }));
    expect(s.phase).toBe("lobby");
  });

  it("두 사람이 동시에 start 를 보내면 먼저 들어온 사람 것으로 통일", () => {
    const fromB = ev({ type: "start", playerId: B.playerId, round: 0, sentenceId: 7, startAt: 3000 });
    const fromA = ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 9, startAt: 3000 });
    const s1 = run(createDuelState(A.playerId), presence([A, B]), fromB, fromA);
    const s2 = run(createDuelState(B.playerId), presence([A, B]), fromA, fromB);
    expect(s1.sentenceId).toBe(9);
    expect(s2.sentenceId).toBe(9);
  });

  it("시작하면 내 준비 상태는 풀린다", () => {
    expect(playingAsA().myReady).toBe(false);
  });
});

describe("진행과 승자 판정", () => {
  it("상대 progress 를 저장", () => {
    const s = run(playingAsA(), ev({ type: "progress", playerId: B.playerId, round: 0, typedJamo: 10, correctJamo: 9, progress: 0.3 }));
    expect(s.progress[B.playerId]).toEqual({ typedJamo: 10, correctJamo: 9, progress: 0.3 });
  });

  it("명단 밖·이전 라운드 progress 는 무시", () => {
    const s = run(
      playingAsA(),
      presence([A, B, C]),
      ev({ type: "progress", playerId: C.playerId, round: 0, typedJamo: 1, correctJamo: 1, progress: 0.1 }),
      ev({ type: "progress", playerId: B.playerId, round: 5, typedJamo: 1, correctJamo: 1, progress: 0.1 }),
    );
    expect(s.progress).toEqual({});
  });

  it("한 명이 끝나면 유예 시간 뒤 판 결과, 끝낸 사람 승리", () => {
    let s = run(playingAsA(), finish(A.playerId, 12_000, 22_000));
    expect(s.phase).toBe("playing");
    expect(s.finishDeadline).toBe(22_000 + FINISH_GRACE_MS);
    expect(s.progress[A.playerId].progress).toBe(1);
    s = run(s, tick(22_000 + FINISH_GRACE_MS - 1));
    expect(s.phase).toBe("playing");
    s = run(s, tick(22_000 + FINISH_GRACE_MS));
    expect(s.phase).toBe("between");
    expect(outcome(s)).toEqual({ kind: "win", winnerId: A.playerId, byForfeit: false });
  });

  it("둘 다 끝나면 바로 판 결과, 걸린 시간이 짧은 사람이 승리", () => {
    const s = run(playingAsA(), finish(A.playerId, 15_000, 25_000), finish(B.playerId, 14_000, 25_100));
    expect(s.phase).toBe("between");
    expect(outcome(s)).toEqual({ kind: "win", winnerId: B.playerId, byForfeit: false });
  });

  it("동시 완주(같은 시간)는 무승부", () => {
    const s = run(playingAsA(), finish(B.playerId, 15_000, 25_000), finish(A.playerId, 15_000, 25_000));
    expect(s.phase).toBe("between");
    expect(outcome(s)).toEqual({ kind: "draw" });
  });

  it("같은 사람의 finish 가 두 번 와도 처음 기록 유지", () => {
    const s = run(playingAsA(), finish(B.playerId, 15_000, 25_000), finish(B.playerId, 9_000, 25_000));
    expect(s.results[B.playerId].timeMs).toBe(15_000);
  });

  it("유예 뒤 늦게 도착한 기록도 결과에 보인다", () => {
    const s = run(playingAsA(), finish(A.playerId, 12_000, 22_000), tick(40_000), finish(B.playerId, 30_000, 40_001));
    expect(s.phase).toBe("between");
    expect(s.results[B.playerId]).toBeDefined();
    expect(outcome(s)).toMatchObject({ winnerId: A.playerId });
  });
});

describe("이탈", () => {
  it("대기실: 상대가 나가면 목록에서 사라진다", () => {
    const s = run(createDuelState(A.playerId), presence([A, B]), presence([A]));
    expect(participants(s).map((p) => p.playerId)).toEqual([A.playerId]);
  });

  it("경기 중: 10초 안에 돌아오면 계속", () => {
    let s = run(playingAsA(), presence([A], 11_000));
    expect(s.opponentGoneSince).toBe(11_000);
    s = run(s, tick(15_000), presence([A, B], 16_000));
    expect(s.opponentGoneSince).toBeNull();
    s = run(s, tick(11_000 + RECONNECT_GRACE_MS + 1));
    expect(s.phase).toBe("playing");
  });

  it("경기 중: 10초 넘게 없으면 부전승", () => {
    const s = run(playingAsA(), presence([A], 11_000), tick(11_000 + RECONNECT_GRACE_MS));
    expect(s.phase).toBe("finished");
    expect(s.forfeitBy).toBe(B.playerId);
    expect(outcome(s)).toEqual({ kind: "win", winnerId: A.playerId, byForfeit: true });
  });

  it("경기 중: 상대가 새로고침(새 세션)으로 들어오면 바로 부전승", () => {
    const s = run(playingAsA(), presence([A, { ...B, joinedAt: 9_999 }], 11_000));
    expect(s.phase).toBe("finished");
    expect(s.forfeitBy).toBe(B.playerId);
  });

  it("카운트다운 중 이탈도 같은 규칙", () => {
    const s = run(
      createDuelState(A.playerId),
      presence([A, B]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 3000 }),
      presence([A], 100),
      tick(100 + RECONNECT_GRACE_MS),
    );
    expect(s.phase).toBe("finished");
    expect(s.forfeitBy).toBe(B.playerId);
  });

  it("부전승 뒤 상대 finish 는 무시", () => {
    const s = run(playingAsA(), presence([A], 11_000), tick(30_000), finish(B.playerId, 1, 30_001));
    expect(s.results[B.playerId]).toBeUndefined();
  });
});

describe("재대결", () => {
  const finishedAsA = () => finishedSeries();

  it("둘 다 원하면 대기실을 거치지 않고 새 시리즈(호스트가 start)", () => {
    let s = run(finishedAsA(), ev({ type: "rematch", playerId: A.playerId, round: LAST }));
    expect(s.phase).toBe("finished");
    expect(s.rematchBy).toEqual([A.playerId]);
    s = run(s, ev({ type: "rematch", playerId: B.playerId, round: LAST }));
    expect(s.phase).toBe("finished");
    s = run(s, ev({ type: "start", playerId: A.playerId, round: LAST + 1, sentenceId: 2, startAt: 200_000 }, 197_000));
    expect(s).toMatchObject({ phase: "countdown", round: LAST + 1, myReady: false, results: {}, progress: {}, rounds: [], rematchBy: [] });
  });

  it("대기실로 간 뒤 상대의 이전 라운드 준비 상태는 세지 않는다", () => {
    const s = run(finishedAsA(), { type: "toLobby" }, presence([A, { ...B, ready: true, round: LAST }]));
    expect(isOpponentReady(s)).toBe(false);
    expect(isOpponentReady(run(s, presence([A, { ...B, ready: true, round: LAST + 1 }])))).toBe(true);
  });

  it("늦게 들어온 사람은 상대 라운드를 따라간다", () => {
    const s = run(createDuelState(B.playerId), presence([{ ...A, round: 3 }, B]));
    expect(s.round).toBe(3);
  });

  it("상대가 나간 뒤 다시 하기를 누르면 혼자 대기실로", () => {
    const s = run(finishedAsA(), presence([A]), ev({ type: "rematch", playerId: A.playerId, round: LAST }));
    expect(opponentAvailable(run(finishedAsA(), presence([A])))).toBe(false);
    expect(s.phase).toBe("lobby");
    expect(s.round).toBe(LAST + 1);
  });

  it("재대결을 기다리는 중 상대가 나가면 결과 화면에 남는다(알림은 화면이)", () => {
    const s = run(finishedAsA(), ev({ type: "rematch", playerId: A.playerId, round: LAST }), presence([A]));
    expect(s.phase).toBe("finished");
    expect(opponentAvailable(s)).toBe(false);
  });

  it("다른 라운드의 rematch 는 무시", () => {
    const s = run(finishedAsA(), ev({ type: "rematch", playerId: B.playerId, round: 7 }));
    expect(s.rematchBy).toEqual([]);
  });

  it("대기실에서 다음 시리즈도 정상 진행", () => {
    const s = run(
      finishedAsA(),
      { type: "toLobby" },
      { type: "setReady", ready: true },
      presence([A, { ...B, ready: true, round: LAST + 1 }]),
    );
    expect(shouldHostStart(s)).toBe(true);
    const next = run(s, ev({ type: "start", playerId: A.playerId, round: LAST + 1, sentenceId: 2, startAt: 250_000 }, 247_000));
    expect(next).toMatchObject({ phase: "countdown", round: LAST + 1, sentenceId: 2, rounds: [] });
  });
});

// ---------------------------------------------------------------------------
// 보강 (TDD): 빠진 경우와 버그 의심 시나리오

describe("보강: 정원", () => {
  it("빈 presence 에서는 connecting, 참가자 없음", () => {
    const s = run(createDuelState(A.playerId), presence([]));
    expect(roomStatus(s)).toBe("connecting");
    expect(participants(s)).toEqual([]);
    expect(hostId(s)).toBeNull();
  });

  it("네 번째도 full", () => {
    const D: PresenceMeta = { ...C, playerId: "dddd-4444", joinedAt: 400 };
    expect(roomStatus(run(createDuelState(D.playerId), presence([A, B, C, D])))).toBe("full");
  });

  it("앞사람이 나가 자리가 나면 세 번째가 참가자가 된다(대기실)", () => {
    const s = run(createDuelState(C.playerId), presence([A, B, C]), presence([A, C]));
    expect(roomStatus(s)).toBe("joined");
    expect(participants(s).map((p) => p.playerId)).toEqual([A.playerId, C.playerId]);
  });

  it("카운트다운 중 들어온 세 번째는 명단에 없고 full", () => {
    const s = run(
      createDuelState(C.playerId),
      presence([A, B, C]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 3000 }),
    );
    expect(s.phase).toBe("lobby"); // 명단 밖이므로 시작하지 않음
    expect(roomStatus(s)).toBe("full");
  });
});

describe("보강: 호스트 승계", () => {
  it("결과 화면에서 호스트가 나간 뒤 대기실로 가면 남은 사람이 호스트, 새로 온 사람보다 앞", () => {
    const s = run(finishedSeries(B.playerId), presence([B]));
    const asB = run(s, ev({ type: "rematch", playerId: B.playerId, round: LAST }), presence([B, C]));
    expect(asB.phase).toBe("lobby");
    expect(hostId(asB)).toBe(B.playerId);
  });

  it("경기 중 호스트가 나가도 명단은 유지되고, 대기실로 오면 남은 사람이 호스트", () => {
    const asB = run(
      createDuelState(B.playerId),
      presence([A, B]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 3000 }, 0),
      tick(3000),
      presence([B], 4000),
    );
    expect(hostId(asB)).toBe(A.playerId); // 경기 중엔 고정 명단 기준
    const lobby = run(asB, tick(4000 + RECONNECT_GRACE_MS), ev({ type: "rematch", playerId: B.playerId, round: 0 }));
    expect(lobby.phase).toBe("lobby");
    expect(hostId(lobby)).toBe(B.playerId);
  });
});

describe("보강: 승자 판정", () => {
  it("결과가 없으면 none", () => {
    expect(outcome(playingAsA())).toEqual({ kind: "none" });
  });

  it("나만 못 끝내면 상대 승리", () => {
    const s = run(playingAsA(), finish(B.playerId, 9000, 19_000), tick(19_000 + FINISH_GRACE_MS));
    expect(outcome(s)).toEqual({ kind: "win", winnerId: B.playerId, byForfeit: false });
  });

  it("완주한 뒤 나간 상대는 그 판의 부전패가 아니다(먼저 끝낸 사람이 이김)", () => {
    const s = run(playingAsA(), finish(B.playerId, 9000, 19_000), presence([A], 19_100), tick(19_100 + RECONNECT_GRACE_MS));
    expect(s.phase).toBe("between");
    expect(s.forfeitBy).toBeNull();
    expect(outcome(s)).toEqual({ kind: "win", winnerId: B.playerId, byForfeit: false });
  });

  it("완주한 상대가 새로고침해 다시 들어와도 기록대로 판정, 나는 유예 동안 계속 친다", () => {
    let s = run(playingAsA(), finish(B.playerId, 9000, 19_000), presence([A, { ...B, joinedAt: 18_000 }], 19_100));
    expect(s.forfeitBy).toBeNull();
    expect(s.phase).toBe("playing");
    s = run(s, tick(19_000 + FINISH_GRACE_MS));
    expect(s.phase).toBe("between");
    expect(outcome(s)).toMatchObject({ winnerId: B.playerId, byForfeit: false });
  });

  it("1ms 차이도 승패가 갈린다", () => {
    const s = run(playingAsA(), finish(A.playerId, 10_001, 20_000), finish(B.playerId, 10_000, 20_000));
    expect(outcome(s)).toMatchObject({ kind: "win", winnerId: B.playerId });
  });

  it("finish 가 progress 보다 먼저 와도 진행률 1", () => {
    const s = run(playingAsA(), finish(B.playerId, 9000, 19_000));
    expect(s.progress[B.playerId].progress).toBe(1);
  });

  it("완주한 사람의 늦은 progress 는 무시", () => {
    const s = run(
      playingAsA(),
      finish(B.playerId, 9000, 19_000),
      ev({ type: "progress", playerId: B.playerId, round: 0, typedJamo: 3, correctJamo: 3, progress: 0.2 }),
    );
    expect(s.progress[B.playerId].progress).toBe(1);
  });
});

describe("보강: 재대결", () => {
  const finishedAsA = () => finishedSeries();

  it("상대의 rematch 가 내가 결과 화면에 가기 전에 와도 기억한다", () => {
    // 상대는 먼저 결과 화면에 가서 다시 하기를 눌렀고, 나는 아직 마지막 판의 유예 시간 중
    const one = run(playingAsA(), finish(A.playerId, 12_000, 22_000), finish(B.playerId, 13_000, 22_100));
    let s = one;
    for (let r = 1; r < LAST; r++) {
      s = run(s, ev({ type: "start", playerId: A.playerId, round: r, sentenceId: 3 + r, startAt: r * 30_000 }, r * 30_000 - COUNTDOWN_MS), tick(r * 30_000));
      s = run(s, finish(A.playerId, 12_000, r * 30_000 + 12_000, r), finish(B.playerId, 13_000, r * 30_000 + 13_000, r));
    }
    const t = 900_000;
    s = run(
      s,
      ev({ type: "start", playerId: A.playerId, round: LAST, sentenceId: 30, startAt: t }, t - COUNTDOWN_MS),
      tick(t),
      finish(A.playerId, 12_000, t + 12_000, LAST),
      ev({ type: "rematch", playerId: B.playerId, round: LAST }, t + 12_100),
      tick(t + 12_000 + FINISH_GRACE_MS),
    );
    expect(s.phase).toBe("finished");
    const next = run(s, ev({ type: "rematch", playerId: A.playerId, round: LAST }));
    expect(next.rematchBy).toEqual([B.playerId, A.playerId]);
  });

  it("같은 사람이 rematch 를 두 번 보내도 한 번으로", () => {
    const s = run(finishedAsA(), ev({ type: "rematch", playerId: B.playerId, round: LAST }), ev({ type: "rematch", playerId: B.playerId, round: LAST }));
    expect(s.rematchBy).toEqual([B.playerId]);
    expect(s.phase).toBe("finished");
  });

  it("대기실로 간 뒤 늦게 도착한 지난 라운드 ready 이벤트는 준비로 세지 않는다", () => {
    const s = run(finishedAsA(), { type: "toLobby" }, ev({ type: "ready", playerId: B.playerId, round: LAST, ready: true }));
    expect(s.round).toBe(LAST + 1);
    expect(isOpponentReady(s)).toBe(false);
  });

  it("새 라운드의 ready 이벤트는 바로 반영", () => {
    const s = run(finishedAsA(), { type: "toLobby" }, ev({ type: "ready", playerId: B.playerId, round: LAST + 1, ready: true }));
    expect(isOpponentReady(s)).toBe(true);
  });

  it("지난 라운드 start 는 새 라운드 대기실에서 무시", () => {
    const s = run(finishedAsA(), { type: "toLobby" }, ev({ type: "start", playerId: A.playerId, round: LAST, sentenceId: 4, startAt: 1 }));
    expect(s.phase).toBe("lobby");
  });

  it("대기실·경기 중엔 setReady 는 대기실에서만 바뀐다", () => {
    expect(run(playingAsA(), { type: "setReady", ready: true }).myReady).toBe(false);
  });

  it("부전승 뒤 상대가 같은 세션으로 돌아오면 재대결 가능", () => {
    const s = run(playingAsA(), presence([A], 11_000), tick(11_000 + RECONNECT_GRACE_MS), presence([A, B]));
    expect(s.phase).toBe("finished");
    // 부전승으로 끝난 경기는 상대가 돌아와도 결과는 유지, 재대결은 '대기실로'
    expect(outcome(s)).toMatchObject({ byForfeit: true });
    expect(opponentAvailable(s)).toBe(false);
  });
});

describe("보강: 연결 끊김", () => {
  it("유예 직전(9.999초)에는 아직 경기 중", () => {
    const s = run(playingAsA(), presence([A], 11_000), tick(11_000 + RECONNECT_GRACE_MS - 1));
    expect(s.phase).toBe("playing");
  });

  it("끊긴 시각은 처음 사라진 시각 기준(presence 가 여러 번 와도 늘어나지 않음)", () => {
    const s = run(playingAsA(), presence([A], 11_000), presence([A], 15_000));
    expect(s.opponentGoneSince).toBe(11_000);
  });

  it("재접속 후 다시 끊기면 새로 10초", () => {
    const s = run(playingAsA(), presence([A], 11_000), presence([A, B], 12_000), presence([A], 20_000), tick(29_999));
    expect(s.phase).toBe("playing");
    expect(run(s, tick(30_000)).phase).toBe("finished");
  });

  it("대기실에서는 끊김 유예를 쓰지 않는다", () => {
    const s = run(createDuelState(A.playerId), presence([A, B]), presence([A], 100), tick(100_000));
    expect(s.phase).toBe("lobby");
    expect(s.opponentGoneSince).toBeNull();
  });
});

describe("보강: 카운트다운 타이밍", () => {
  it("보정 클램프 경계값", () => {
    expect(localStartAt(10_000 + COUNTDOWN_MS, 10_000)).toBe(10_000 + COUNTDOWN_MS);
    expect(localStartAt(10_000 + COUNTDOWN_MS - 1000, 10_000)).toBe(10_000 + COUNTDOWN_MS - 1000);
    expect(localStartAt(10_000 + COUNTDOWN_MS - 1001, 10_000)).toBe(10_000 + COUNTDOWN_MS - 1000);
    expect(localStartAt(10_000 + COUNTDOWN_MS + 1, 10_000)).toBe(10_000 + COUNTDOWN_MS);
  });

  it("원격 start 는 보정된 시각, 내 start 는 그대로", () => {
    const remote = run(
      createDuelState(B.playerId),
      presence([A, B]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 0 }, 50_000),
    );
    expect(remote.startAt).toBe(50_000 + COUNTDOWN_MS - 1000);
    const local = run(
      createDuelState(A.playerId),
      presence([A, B]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 99_999 }, 50_000),
    );
    expect(local.startAt).toBe(99_999);
  });

  it("남은 초: 경계와 카운트다운이 아닐 때 0", () => {
    const s = run(createDuelState(A.playerId), presence([A, B]), ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 3000 }));
    expect(countdownSeconds(s, 0)).toBe(3);
    expect(countdownSeconds(s, 1)).toBe(3);
    expect(countdownSeconds(s, 1000)).toBe(2);
    expect(countdownSeconds(s, 2001)).toBe(1);
    expect(countdownSeconds(s, 3000)).toBe(0);
    expect(countdownSeconds(s, 9999)).toBe(0);
    expect(countdownSeconds(createDuelState(A.playerId), 0)).toBe(0);
    expect(countdownSeconds(playingAsA(), 0)).toBe(0);
  });

  it("동시 start: 늦게 들어온 사람의 start 는 먼저 들어온 사람 것을 덮지 않는다", () => {
    const s = run(
      createDuelState(B.playerId),
      presence([A, B]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 9, startAt: 3000 }),
      ev({ type: "start", playerId: B.playerId, round: 0, sentenceId: 7, startAt: 3000 }),
    );
    expect(s.sentenceId).toBe(9);
    expect(s.startedBy).toBe(A.playerId);
  });

  it("같은 사람이 start 를 두 번 보내면(개발 모드 이중 실행 등) 첫 번째 유지", () => {
    const s = run(
      createDuelState(A.playerId),
      presence([A, B]),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 9, startAt: 3000 }),
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 2, startAt: 3500 }),
    );
    expect(s.sentenceId).toBe(9);
  });

  it("경기가 이미 시작된 뒤 도착한 start 는 무시", () => {
    const s = run(playingAsA(), ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 1 }));
    expect(s.sentenceId).toBe(3);
    expect(s.phase).toBe("playing");
  });

  it("준비 취소와 start 가 엇갈리면 start 를 따른다(양쪽 상태가 갈라지지 않게)", () => {
    const s = run(
      createDuelState(B.playerId),
      presence([A, B]),
      { type: "setReady", ready: true },
      { type: "setReady", ready: false },
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 3000 }),
    );
    expect(s.phase).toBe("countdown");
  });
});
