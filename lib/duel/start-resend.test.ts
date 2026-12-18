import { describe, expect, it } from "vitest";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "./machine";
import { COUNTDOWN_MS, type DuelEvent, type PresenceMeta } from "./protocol";
import {
  START_RESEND_INTERVAL_MS,
  START_RESEND_MAX,
  opponentAwaitingStart,
  pendingStartOf,
  stepStartResend,
  type PendingStart,
} from "./start-resend";

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "가나", ready: false, joinedAt: 100, round: 0 };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "다라", ready: false, joinedAt: 200, round: 0 };

type StartEvent = Extract<DuelEvent, { type: "start" }>;

const run = (state: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, state);
const presence = (members: PresenceMeta[], now = 0): DuelAction => ({ type: "presence", members, now });
const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
const tick = (now: number): DuelAction => ({ type: "tick", now });

const START0: StartEvent = { type: "start", playerId: A.playerId, round: 0, sentenceId: 3, startAt: COUNTDOWN_MS };

/** A(호스트) 시점: 대기실에서 둘 다 준비 → 첫 start 를 보냄(시각 0). B 는 아직 준비 상태(받지 못함) */
const hostAfterLobbyStart = () =>
  run(createDuelState(A.playerId), presence([A, { ...B, ready: true }]), { type: "setReady", ready: true }, ev(START0, 0));

/** A 시점: 0판을 끝내고 판 사이에서 1판 start 를 보냄(시각 now). B 의 presence 는 아직 0판 */
const START1: StartEvent = { type: "start", playerId: A.playerId, round: 1, sentenceId: 5, startAt: 40_000 + COUNTDOWN_MS };
const hostAfterNextStart = () => {
  const finish = (playerId: string, timeMs: number, now: number): DuelAction =>
    ev({ type: "finish", playerId, round: 0, wpm: 300, accuracy: 95, timeMs }, now);
  const between = run(hostAfterLobbyStart(), presence([A, B]), tick(COUNTDOWN_MS), finish(A.playerId, 10_000, 13_000), finish(B.playerId, 11_000, 14_000));
  expect(between.phase).toBe("between");
  return run(between, ev(START1, 40_000));
};

describe("opponentAwaitingStart: 상대가 start 를 아직 못 받았는지", () => {
  it("대기실 첫 start: 상대 presence 가 같은 번호에 아직 준비 상태면 못 받은 것", () => {
    const s = hostAfterLobbyStart();
    expect(s.phase).toBe("countdown");
    expect(opponentAwaitingStart(s, START0)).toBe(true);
  });

  it("대기실 첫 start: 받으면 상대 준비가 풀리므로(ready=false) 받은 것", () => {
    const s = run(hostAfterLobbyStart(), presence([A, B]));
    expect(opponentAwaitingStart(s, START0)).toBe(false);
  });

  it("상대 presence 번호가 start 보다 작으면 못 받은 것(다음 판)", () => {
    const s = hostAfterNextStart();
    expect(opponentAwaitingStart(s, START1)).toBe(true);
    expect(opponentAwaitingStart(run(s, presence([A, { ...B, round: 1 }])), START1)).toBe(false);
  });
});

describe("stepStartResend", () => {
  it("상대가 못 받았으면 1초마다 같은 start 를 다시 보낸다(번호·문장·시작 시각 그대로)", () => {
    const s = hostAfterLobbyStart();
    let p: PendingStart | null = pendingStartOf(START0, 0);
    let step = stepStartResend(s, p, START_RESEND_INTERVAL_MS - 1);
    expect(step).toEqual({ send: false, pending: p });
    step = stepStartResend(s, p, START_RESEND_INTERVAL_MS);
    expect(step.send).toBe(true);
    p = step.pending;
    expect(p).toEqual({ event: START0, lastSentAt: START_RESEND_INTERVAL_MS, resends: 1 });
    expect(stepStartResend(s, p, START_RESEND_INTERVAL_MS * 2 - 1).send).toBe(false);
    expect(stepStartResend(s, p, START_RESEND_INTERVAL_MS * 2).send).toBe(true);
  });

  it("경기가 시작된 뒤에도(playing) 못 받았으면 계속 보낸다", () => {
    const s = run(hostAfterLobbyStart(), tick(COUNTDOWN_MS));
    expect(s.phase).toBe("playing");
    expect(stepStartResend(s, pendingStartOf(START0, 0), COUNTDOWN_MS).send).toBe(true);
  });

  it("다음 판 start 도 상대 presence 가 지난 번호면 다시 보낸다", () => {
    const s = hostAfterNextStart();
    expect(stepStartResend(s, pendingStartOf(START1, 40_000), 41_000).send).toBe(true);
  });

  it("상대 presence 가 받은 것으로 보이면 멈춘다", () => {
    const s = run(hostAfterLobbyStart(), presence([A, B]));
    expect(stepStartResend(s, pendingStartOf(START0, 0), 5_000)).toEqual({ send: false, pending: null });
  });

  it("상대의 이번 판 progress 가 오면 멈춘다(presence 가 늦어도)", () => {
    const s = run(
      hostAfterLobbyStart(),
      tick(COUNTDOWN_MS),
      ev({ type: "progress", playerId: B.playerId, round: 0, typedJamo: 2, correctJamo: 2, progress: 0.1 }),
    );
    expect(stepStartResend(s, pendingStartOf(START0, 0), 5_000)).toEqual({ send: false, pending: null });
  });

  it("상대의 이번 판 finish 가 오면 멈춘다", () => {
    const s = run(hostAfterLobbyStart(), tick(COUNTDOWN_MS), ev({ type: "finish", playerId: B.playerId, round: 0, wpm: 300, accuracy: 90, timeMs: 9_000 }, 12_000));
    expect(stepStartResend(s, pendingStartOf(START0, 0), 12_500)).toEqual({ send: false, pending: null });
  });

  it("판이 끝나면(카운트다운·경기를 벗어나면) 멈춘다", () => {
    const s = run(
      hostAfterLobbyStart(),
      tick(COUNTDOWN_MS),
      ev({ type: "finish", playerId: A.playerId, round: 0, wpm: 300, accuracy: 90, timeMs: 9_000 }, 12_000),
      tick(30_000),
    );
    expect(s.phase).toBe("between");
    expect(stepStartResend(s, pendingStartOf(START0, 0), 30_000)).toEqual({ send: false, pending: null });
  });

  it("다른 번호의 판이면 멈춘다", () => {
    const s = hostAfterNextStart();
    expect(stepStartResend(s, pendingStartOf(START0, 0), 41_000)).toEqual({ send: false, pending: null });
  });

  it("상대가 나가면 멈춘다", () => {
    const s = run(hostAfterLobbyStart(), presence([A], 500));
    expect(stepStartResend(s, pendingStartOf(START0, 0), 1_000)).toEqual({ send: false, pending: null });
  });

  it("내가 호스트가 아니거나 이번 판 start 를 내가 보낸 게 아니면 멈춘다", () => {
    // B 시점: B 가 보낸 start 를 기억하고 있지만 지금 판은 A 가 시작했다
    const asB = run(createDuelState(B.playerId), presence([{ ...A, ready: true }, B]), { type: "setReady", ready: true }, ev(START0, 0));
    const mine: StartEvent = { ...START0, playerId: B.playerId };
    expect(stepStartResend(asB, pendingStartOf(mine, 0), 1_000)).toEqual({ send: false, pending: null });
  });

  it(`최대 ${START_RESEND_MAX}번까지만 다시 보낸다`, () => {
    const s = run(hostAfterLobbyStart(), tick(COUNTDOWN_MS));
    let p: PendingStart | null = pendingStartOf(START0, 0);
    let sent = 0;
    for (let t = 1; t <= 40 && p; t++) {
      const step = stepStartResend(s, p, t * START_RESEND_INTERVAL_MS);
      if (step.send) sent++;
      p = step.pending;
    }
    expect(sent).toBe(START_RESEND_MAX);
    expect(p).toBeNull();
  });

  it("기억한 start 가 없으면 아무것도 안 한다", () => {
    expect(stepStartResend(hostAfterLobbyStart(), null, 5_000)).toEqual({ send: false, pending: null });
  });
});

describe("다시 받은 start 는 리듀서가 무시한다", () => {
  /** B 시점: A 의 첫 start 를 받음 */
  const guestCounting = () =>
    run(createDuelState(B.playerId), presence([{ ...A, ready: true }, B]), { type: "setReady", ready: true }, ev(START0, 0));

  it("카운트다운 중 같은 start → 그대로(시작 시각도 안 바뀜)", () => {
    const s = guestCounting();
    expect(run(s, ev(START0, 1_000))).toBe(s);
  });

  it("경기 중 같은 start → 그대로", () => {
    const s = run(guestCounting(), tick(COUNTDOWN_MS));
    expect(s.phase).toBe("playing");
    expect(run(s, ev(START0, 4_000))).toBe(s);
  });

  it("판 사이에 지난 판 start → 그대로", () => {
    const s = run(
      guestCounting(),
      tick(COUNTDOWN_MS),
      ev({ type: "finish", playerId: A.playerId, round: 0, wpm: 300, accuracy: 90, timeMs: 9_000 }, 12_000),
      ev({ type: "finish", playerId: B.playerId, round: 0, wpm: 300, accuracy: 90, timeMs: 9_500 }, 12_500),
    );
    expect(s.phase).toBe("between");
    expect(run(s, ev(START0, 13_000))).toBe(s);
  });

  it("다음 판 start 를 두 번 받아도 한 번만 반영", () => {
    const between = run(
      guestCounting(),
      tick(COUNTDOWN_MS),
      ev({ type: "finish", playerId: A.playerId, round: 0, wpm: 300, accuracy: 90, timeMs: 9_000 }, 12_000),
      ev({ type: "finish", playerId: B.playerId, round: 0, wpm: 300, accuracy: 90, timeMs: 9_500 }, 12_500),
    );
    const once = run(between, ev(START1, 40_000));
    expect(once.round).toBe(1);
    expect(run(once, ev(START1, 41_000))).toBe(once);
  });
});
