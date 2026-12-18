import { describe, expect, it } from "vitest";
import { evaluateChars } from "@/lib/practice";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "./machine";
import { COUNTDOWN_MS, type DuelEvent, type PresenceMeta } from "./protocol";
import {
  HIT_THROTTLE_MS,
  clampProgress,
  createTypoTracker,
  finishedFirst,
  laneState,
  opponentSlipped,
  raceLanes,
  trackTypo,
} from "./race";

describe("clampProgress", () => {
  it("0..1 로 자른다", () => {
    expect(clampProgress(-0.2)).toBe(0);
    expect(clampProgress(0)).toBe(0);
    expect(clampProgress(0.42)).toBe(0.42);
    expect(clampProgress(1)).toBe(1);
    expect(clampProgress(1.7)).toBe(1);
  });
  it("숫자가 아니면 0", () => {
    expect(clampProgress(Number.NaN)).toBe(0);
    expect(clampProgress(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("finishedFirst", () => {
  it("완주 안 했으면 아니다", () => expect(finishedFirst({}, "a")).toBe(false));
  it("혼자 완주했으면 1등", () => expect(finishedFirst({ a: { wpm: 1, accuracy: 1, timeMs: 5000 } }, "a")).toBe(true));
  it("더 빠른 사람이 1등, 늦은 사람은 아니다", () => {
    const results = { a: { wpm: 1, accuracy: 1, timeMs: 5000 }, b: { wpm: 1, accuracy: 1, timeMs: 6000 } };
    expect(finishedFirst(results, "a")).toBe(true);
    expect(finishedFirst(results, "b")).toBe(false);
  });
  it("같은 시간이면(비김) 아무도 1등이 아니다", () => {
    const results = { a: { wpm: 1, accuracy: 1, timeMs: 5000 }, b: { wpm: 1, accuracy: 1, timeMs: 5000 } };
    expect(finishedFirst(results, "a")).toBe(false);
    expect(finishedFirst(results, "b")).toBe(false);
  });
});

describe("laneState", () => {
  const base = { finished: false, first: false, hit: false, typing: false };
  it("기본은 가만히", () => expect(laneState(base)).toBe("idle"));
  it("치는 중이면 typing", () => expect(laneState({ ...base, typing: true })).toBe("typing"));
  it("오타 맞음이 타이핑보다 먼저", () => expect(laneState({ ...base, typing: true, hit: true })).toBe("hit"));
  it("먼저 완주하면 win", () => expect(laneState({ ...base, finished: true, first: true, hit: true, typing: true })).toBe("win"));
  it("늦게 완주하면 판이 끝날 때까지 가만히", () => expect(laneState({ ...base, finished: true, typing: true, hit: true })).toBe("idle"));
});

describe("trackTypo (내 확정 오타 → 맞음 흔들기)", () => {
  const target = "한글 타자";
  const step = (tracker: ReturnType<typeof createTypoTracker>, value: string, composing: boolean, now: number) =>
    trackTypo(tracker, evaluateChars(target, value, composing), composing, now);

  it("맞게 치면 흔들리지 않는다", () => {
    let t = createTypoTracker();
    for (const [i, v] of ["ㅎ", "하", "한", "한ㄱ", "한그", "한글"].entries()) {
      const r = step(t, v, true, i * 100);
      expect(r.hit).toBe(false);
      t = r.tracker;
    }
    expect(step(t, "한글", false, 1000).hit).toBe(false);
  });

  it("조합 중인 글자는 틀려 보여도 흔들리지 않는다", () => {
    const r = step(createTypoTracker(), "핟", true, 0);
    expect(r.hit).toBe(false);
  });

  it("확정된 틀린 글자가 새로 생기면 흔들린다", () => {
    const first = step(createTypoTracker(), "한", false, 0);
    const r = step(first.tracker, "한기", false, 100);
    // '기' 는 '글' 의 조합 중간이 아니므로 확정 오타
    expect(r.hit).toBe(true);
    expect(r.tracker.lastHitAt).toBe(100);
  });

  it("조합이 끝나는 순간(compositionend) 틀린 글자가 확정되면 흔들린다", () => {
    const composing = step(createTypoTracker(), "핟", true, 0);
    expect(step(composing.tracker, "핟", false, 50).hit).toBe(true);
  });

  it("이미 틀린 글자 그대로면 다시 흔들리지 않는다", () => {
    const a = step(createTypoTracker(), "핟", false, 0);
    expect(a.hit).toBe(true);
    const b = step(a.tracker, "핟글", false, 2000);
    expect(b.hit).toBe(false);
  });

  it("목표보다 길게 친 글자도 오타", () => {
    const a = step(createTypoTracker(), "한글 타자", false, 0);
    expect(a.hit).toBe(false);
    expect(step(a.tracker, "한글 타자a", false, 100).hit).toBe(true);
  });

  it(`연달아 틀려도 ${HIT_THROTTLE_MS}ms 에 한 번만`, () => {
    const a = step(createTypoTracker(), "핟", false, 0);
    expect(a.hit).toBe(true);
    const b = step(a.tracker, "핟x", false, HIT_THROTTLE_MS - 1);
    expect(b.hit).toBe(false);
    const c = step(b.tracker, "핟xy", false, HIT_THROTTLE_MS);
    expect(c.hit).toBe(true);
  });

  it("지웠다가 다시 틀리면 다시 흔들린다(간격이 지났다면)", () => {
    const a = step(createTypoTracker(), "핟", false, 0);
    const b = step(a.tracker, "", false, 100);
    expect(b.hit).toBe(false);
    expect(step(b.tracker, "핟", false, 1000).hit).toBe(true);
  });
});

describe("opponentSlipped", () => {
  const p = (typedJamo: number, correctJamo: number) => ({ typedJamo, correctJamo, progress: 0 });
  it("깨끗하다가 어긋나기 시작하면 true", () => expect(opponentSlipped(p(3, 3), p(4, 3))).toBe(true));
  it("처음 받은 값이 이미 어긋나 있으면 true", () => expect(opponentSlipped(undefined, p(4, 3))).toBe(true));
  it("계속 맞게 치면 false", () => expect(opponentSlipped(p(3, 3), p(5, 5))).toBe(false));
  it("이미 어긋난 상태에서 더 쳐도 다시 세지 않는다", () => expect(opponentSlipped(p(4, 3), p(5, 3))).toBe(false));
  it("고쳤다가 다시 틀리면 true", () => expect(opponentSlipped(p(3, 3), p(4, 3))).toBe(true));
  it("값이 없으면 false", () => expect(opponentSlipped(p(3, 3), undefined)).toBe(false));
});

describe("raceLanes", () => {
  const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "철수", ready: false, joinedAt: 100, round: 0, character: "ieung" };
  const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "철수", ready: false, joinedAt: 200, round: 0 };
  const run = (s: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, s);
  const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
  const playing = (me: string) =>
    run(
      createDuelState(me),
      { type: "presence", members: [A, B], now: 0 },
      ev({ type: "start", playerId: A.playerId, round: 0, sentenceId: 3, startAt: 10_000 }, 10_000 - COUNTDOWN_MS),
      { type: "tick", now: 10_000 },
    );

  it("내 줄이 먼저, 이름은 방 안 구분 이름, 캐릭터는 presence(없으면 기본)", () => {
    const lanes = raceLanes(playing(B.playerId), { progress: 0.25, keystrokes: 7 });
    expect(lanes.map((l) => [l.playerId, l.isMe, l.name, l.character])).toEqual([
      [B.playerId, true, "철수(2)", "mieum"],
      [A.playerId, false, "철수", "ieung"],
    ]);
    expect(lanes[0]).toMatchObject({ progress: 0.25, keystrokes: 7, finished: false, first: false });
  });

  it("상대 진행은 progress 이벤트에서, 타 수는 typedJamo", () => {
    const s = run(playing(A.playerId), ev({ type: "progress", playerId: B.playerId, round: 0, typedJamo: 12, correctJamo: 10, progress: 0.4 }, 11_000));
    expect(raceLanes(s, { progress: 2, keystrokes: 0 })).toMatchObject([
      { playerId: A.playerId, progress: 1 },
      { playerId: B.playerId, progress: 0.4, keystrokes: 12 },
    ]);
  });

  it("먼저 완주한 사람만 first", () => {
    const s = run(
      playing(A.playerId),
      ev({ type: "finish", playerId: B.playerId, round: 0, wpm: 300, accuracy: 99, timeMs: 5000 }, 15_000),
      ev({ type: "finish", playerId: A.playerId, round: 0, wpm: 250, accuracy: 99, timeMs: 6000 }, 16_000),
    );
    const lanes = raceLanes(s, { progress: 1, keystrokes: 40 });
    expect(lanes.map((l) => [l.finished, l.first])).toEqual([
      [true, false],
      [true, true],
    ]);
    expect(lanes[1].progress).toBe(1);
  });
});
