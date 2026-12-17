import { describe, expect, it } from "vitest";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "./machine";
import { COUNTDOWN_MS, FINISH_GRACE_MS, RECONNECT_GRACE_MS, type PresenceMeta } from "./protocol";
import {
  buildStartEvent,
  inviteUrl,
  lobbyHint,
  lobbySeats,
  matchResultRow,
  meFirst,
  rematchControl,
  playClock,
  playClockKey,
  resultHeadline,
  roomNicknames,
  secondsLeft,
} from "./view";

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "가나", ready: false, joinedAt: 100, round: 0 };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "다라", ready: false, joinedAt: 200, round: 0 };
const run = (s: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, s);
const presence = (members: PresenceMeta[], now = 0): DuelAction => ({ type: "presence", members, now });

const playing = (me = A.playerId) =>
  run(
    createDuelState(me),
    presence([A, B]),
    { type: "event", event: { type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 3000 }, now: 0 },
    { type: "tick", now: 3000 },
  );
const finishOf = (playerId: string, timeMs: number, now = 10_000): DuelAction => ({
  type: "event",
  event: { type: "finish", playerId, round: 0, wpm: 300, accuracy: 90, timeMs },
  now,
});

describe("secondsLeft", () => {
  it("남은 초(올림), 지났으면 0, 없으면 null", () => {
    expect(secondsLeft(null, 0)).toBeNull();
    expect(secondsLeft(10_000, 0)).toBe(10);
    expect(secondsLeft(10_000, 1)).toBe(10);
    expect(secondsLeft(10_000, 9_001)).toBe(1);
    expect(secondsLeft(10_000, 10_000)).toBe(0);
    expect(secondsLeft(10_000, 99_999)).toBe(0);
  });
});

describe("resultHeadline", () => {
  it("승·패·무·부전승·결과 없음", () => {
    expect(resultHeadline({ kind: "win", winnerId: "me", byForfeit: false }, "me")).toBe("이겼어요!");
    expect(resultHeadline({ kind: "win", winnerId: "me", byForfeit: true }, "me")).toBe("상대가 나갔어요 — 부전승이에요");
    expect(resultHeadline({ kind: "win", winnerId: "you", byForfeit: false }, "me")).toBe("아쉽게 졌어요");
    expect(resultHeadline({ kind: "draw" }, "me")).toBe("비겼어요!");
    expect(resultHeadline({ kind: "none" }, "me")).toBe("경기가 끝났어요");
  });
});

describe("meFirst", () => {
  it("내가 먼저, 원본은 그대로", () => {
    const roster = [
      { playerId: "x", nickname: "x", joinedAt: 1 },
      { playerId: "me", nickname: "me", joinedAt: 2 },
    ];
    expect(meFirst(roster, "me").map((r) => r.playerId)).toEqual(["me", "x"]);
    expect(roster[0].playerId).toBe("x");
  });
});

describe("rematchControl", () => {
  const finished = () => run(playing(), finishOf(A.playerId, 5000), finishOf(B.playerId, 6000));

  it("처음: 다시 하기", () => {
    expect(rematchControl(finished())).toEqual({ label: "다시 하기", disabled: false, hint: "" });
  });

  it("내가 누름: 기다리는 중", () => {
    const s = run(finished(), { type: "event", event: { type: "rematch", playerId: A.playerId, round: 0 }, now: 0 });
    expect(rematchControl(s)).toEqual({ label: "상대를 기다리는 중…", disabled: true, hint: "둘 다 누르면 대기실로 돌아가요." });
  });

  it("상대가 누름: 상대가 원해요", () => {
    const s = run(finished(), { type: "event", event: { type: "rematch", playerId: B.playerId, round: 0 }, now: 0 });
    expect(rematchControl(s)).toEqual({
      label: "다시 하기 (상대가 원해요)",
      disabled: false,
      hint: "상대가 한 번 더 하고 싶어 해요.",
    });
  });

  it("상대가 나감: 대기실로", () => {
    const s = run(finished(), presence([A]));
    expect(rematchControl(s)).toEqual({ label: "대기실로", disabled: false, hint: "상대가 방을 나갔어요." });
  });
});

describe("lobbySeats / lobbyHint", () => {
  it("혼자: 내 자리 + 빈자리, 친구 기다림 안내", () => {
    const s = run(createDuelState(A.playerId), presence([A]));
    expect(lobbySeats(s)).toEqual([
      { playerId: A.playerId, nickname: "가나", isMe: true, isHost: true, ready: false },
      null,
    ]);
    expect(lobbyHint(s)).toBe("친구가 들어오면 둘 다 준비를 눌러요.");
  });

  it("둘: 준비 상태별 안내", () => {
    const base = run(createDuelState(B.playerId), presence([A, B]));
    expect(lobbySeats(base).map((x) => x && [x.nickname, x.isMe, x.isHost, x.ready])).toEqual([
      ["가나", false, true, false],
      ["다라", true, false, false],
    ]);
    expect(lobbyHint(base)).toBe("준비를 누르면 시작해요.");
    const meReady = run(base, { type: "setReady", ready: true });
    expect(lobbyHint(meReady)).toBe("상대가 준비하길 기다리는 중…");
    const both = run(meReady, presence([{ ...A, ready: true }, B]));
    expect(lobbySeats(both)[0]?.ready).toBe(true);
    expect(lobbyHint(both)).toBe("곧 시작해요!");
  });
});

describe("buildStartEvent", () => {
  it("startAt = 지금 + 카운트다운, 직전 문장 제외", () => {
    const e = buildStartEvent({ meId: "me", round: 2, lastSentenceId: 1, now: 1000, rng: () => 0 });
    expect(e).toEqual({ type: "start", playerId: "me", round: 2, sentenceId: 2, startAt: 1000 + COUNTDOWN_MS });
  });

  it("직전 문장이 없으면 전체에서 고른다", () => {
    expect(buildStartEvent({ meId: "me", round: 0, lastSentenceId: undefined, now: 0, rng: () => 0 }).sentenceId).toBe(1);
  });
});

describe("matchResultRow", () => {
  it("내가 완주했을 때만, 승패 포함", () => {
    const s = run(playing(), finishOf(A.playerId, 5000), finishOf(B.playerId, 6000));
    expect(matchResultRow(s, "K7P2QX", "가나")).toEqual({
      room_code: "K7P2QX",
      nickname: "가나",
      wpm: 300,
      accuracy: 90,
      time_ms: 5000,
      won: true,
    });
    const asB = run(playing(B.playerId), finishOf(A.playerId, 5000), finishOf(B.playerId, 6000));
    expect(matchResultRow(asB, "K7P2QX", "다라")?.won).toBe(false);
  });

  it("미완주·경기 중에는 null", () => {
    expect(matchResultRow(playing(), "K7P2QX", "가나")).toBeNull();
    const s = run(playing(), finishOf(B.playerId, 6000), { type: "tick", now: 10_000 + FINISH_GRACE_MS });
    expect(s.phase).toBe("finished");
    expect(matchResultRow(s, "K7P2QX", "가나")).toBeNull();
  });

  it("무승부는 won=false", () => {
    const s = run(playing(), finishOf(A.playerId, 5000), finishOf(B.playerId, 5000));
    expect(matchResultRow(s, "K7P2QX", "가나")?.won).toBe(false);
  });

  it("부전승: 내가 완주하지 않았으면 기록하지 않는다", () => {
    const s = run(playing(), presence([A], 4000), { type: "tick", now: 4000 + RECONNECT_GRACE_MS });
    expect(s.phase).toBe("finished");
    expect(matchResultRow(s, "K7P2QX", "가나")).toBeNull();
  });
});

describe("inviteUrl", () => {
  it("origin 뒤 /duel/코드, 끝 슬래시 정리", () => {
    expect(inviteUrl("https://kibaeon.vercel.app", "K7P2QX")).toBe("https://kibaeon.vercel.app/duel/K7P2QX");
    expect(inviteUrl("http://localhost:3000/", "K7P2QX")).toBe("http://localhost:3000/duel/K7P2QX");
    expect(inviteUrl("", "K7P2QX")).toBe("/duel/K7P2QX");
  });
});

describe("playClock / playClockKey (경기 화면 표시용 시계)", () => {
  const counting = () =>
    run(createDuelState(A.playerId), presence([A, B]), {
      type: "event",
      event: { type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: COUNTDOWN_MS },
      now: 0,
    });

  it("카운트다운 중: 남은 초(올림), 경과는 0", () => {
    const s = counting();
    expect(s.phase).toBe("countdown");
    expect(playClock(s, 0, null)).toEqual({ countdown: 3, elapsedMs: 0, goneLeft: null, graceLeft: null });
    expect(playClock(s, 2_001, null).countdown).toBe(1);
    expect(playClock(s, 2_001, null).elapsedMs).toBe(0);
  });

  it("경기 중: 경과 = now - startAt, 시작 전 시각이면 0", () => {
    const s = playing();
    expect(s.phase).toBe("playing");
    expect(playClock(s, 3_000, null).elapsedMs).toBe(0);
    expect(playClock(s, 2_990, null).elapsedMs).toBe(0);
    expect(playClock(s, 15_345, null)).toEqual({ countdown: 0, elapsedMs: 12_345, goneLeft: null, graceLeft: null });
  });

  it("완주하면 경과는 완주 시각에서 멈춘다", () => {
    const s = playing();
    expect(playClock(s, 20_000, 8_000).elapsedMs).toBe(5_000);
    expect(playClockKey(s, 20_000, 8_000)).toBe(playClockKey(s, 30_000, 8_000));
  });

  it("상대 완주 후 마감 남은 초", () => {
    const s = run(playing(), finishOf(B.playerId, 5_000, 10_000));
    expect(playClock(s, 10_000, null).graceLeft).toBe(FINISH_GRACE_MS / 1000);
  });

  it("상대 연결 끊김 대기 남은 초", () => {
    const s = run(playing(), presence([A], 10_000));
    expect(playClock(s, 10_000, null).goneLeft).toBe(RECONNECT_GRACE_MS / 1000);
  });

  it("키는 화면에 보이는 값이 바뀔 때만 바뀐다", () => {
    const s = playing();
    expect(playClockKey(s, 3_000, null)).toBe(playClockKey(s, 3_049, null));
    expect(playClockKey(s, 3_049, null)).not.toBe(playClockKey(s, 3_051, null));
    const c = counting();
    expect(playClockKey(c, 0, null)).toBe(playClockKey(c, 999, null));
    expect(playClockKey(c, 999, null)).not.toBe(playClockKey(c, 1_001, null));
  });
});

describe("방 안 같은 닉네임 구분(표시용)", () => {
  const A2: PresenceMeta = { ...A, nickname: "철수" };
  const B2: PresenceMeta = { ...B, nickname: " 철수 " };

  it("대기실 자리: 먼저 들어온 사람은 그대로, 나중 사람은 (2) — 누가 보든 같다", () => {
    const fromA = lobbySeats(run(createDuelState(A.playerId), presence([B2, A2])));
    const fromB = lobbySeats(run(createDuelState(B.playerId), presence([A2, B2])));
    expect(fromA.map((s) => s?.nickname)).toEqual(["철수", " 철수 (2)"]);
    expect(fromB.map((s) => s?.nickname)).toEqual(["철수", " 철수 (2)"]);
  });
  it("경기 중·결과: roomNicknames 가 명단 기준으로 같은 이름을 준다", () => {
    const s = run(
      createDuelState(B.playerId),
      presence([A2, B2]),
      { type: "event", event: { type: "start", playerId: A.playerId, round: 0, sentenceId: 1, startAt: 3000 }, now: 0 },
    );
    const names = roomNicknames(s);
    expect(names.get(A.playerId)).toBe("철수");
    expect(names.get(B.playerId)).toBe(" 철수 (2)");
  });
  it("겹치지 않으면 그대로", () => {
    const names = roomNicknames(run(createDuelState(A.playerId), presence([A, B])));
    expect(names.get(A.playerId)).toBe("가나");
    expect(names.get(B.playerId)).toBe("다라");
  });
});
