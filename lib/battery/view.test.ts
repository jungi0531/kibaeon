import { describe, expect, it } from "vitest";
import { createBatteryGame, type BatteryGame } from "./engine";
import {
  actionFx,
  batteryChanges,
  batteryCharacterState,
  batteryInviteUrl,
  batteryNames,
  lateMessage,
  powerLevel,
  rematchHint,
  resultHeadline,
  resultRows,
  startCountdownSeconds,
  subjectParticle,
  waitingHint,
} from "./view";

const A = "aaaa-0001";
const B = "bbbb-0002";
const C = "cccc-0003";
const make = (): BatteryGame =>
  createBatteryGame({
    game: 1,
    hostId: A,
    startAt: 10_000,
    roster: [
      { playerId: A, nickname: "철수", character: "mieum" },
      { playerId: B, nickname: "영희", character: "ieung" },
      { playerId: C, nickname: "철수", character: "siot" },
    ],
    rng: () => 0,
  });

describe("이름", () => {
  it("같은 닉네임은 입장 순으로 (2)", () => {
    const names = batteryNames(make());
    expect(names.get(A)).toBe("철수");
    expect(names.get(C)).toBe("철수(2)");
  });
});

describe("이/가", () => {
  it("받침이 있으면 이, 없으면 가", () => {
    expect(subjectParticle("철수")).toBe("가");
    expect(subjectParticle("방장")).toBe("이");
    expect(subjectParticle("영희")).toBe("가");
    expect(subjectParticle("민준")).toBe("이");
  });
  it("뒤쪽 괄호·숫자 표기는 숫자 읽기로, 영문은 가", () => {
    expect(subjectParticle("철수(2)")).toBe("가"); // 이
    expect(subjectParticle("철수(3)")).toBe("이"); // 삼
    expect(subjectParticle("Tom")).toBe("가");
    expect(subjectParticle("")).toBe("가");
  });
});

describe("채갔어요 / 늦었어요 문구", () => {
  const names = new Map([
    [A, "방장"],
    [B, "철수"],
  ]);
  it("stolen: 먼저 주운 사람 이름 + 이/가", () => {
    expect(lateMessage({ kind: "stolen", byId: B, word: "사과", at: 0 }, names)).toBe("철수가 채갔어요!");
    expect(lateMessage({ kind: "stolen", byId: A, word: "사과", at: 0 }, names)).toBe("방장이 채갔어요!");
  });
  it("late 이거나 이름을 모르면 한 발 늦었어요!", () => {
    expect(lateMessage({ kind: "late", byId: null, word: "사과", at: 0 }, names)).toBe("한 발 늦었어요!");
    expect(lateMessage({ kind: "stolen", byId: "zzzz", word: "사과", at: 0 }, names)).toBe("한 발 늦었어요!");
  });
});

describe("전력 상태", () => {
  it("1~2칸 저전력, 0칸 방전, 그 밖은 보통", () => {
    expect(powerLevel(0)).toBe("drained");
    expect(powerLevel(1)).toBe("low");
    expect(powerLevel(2)).toBe("low");
    expect(powerLevel(3)).toBe("ok");
    expect(powerLevel(10)).toBe("ok");
  });
  it("캐릭터 자세: 방전 lose, 승리 win, 피격 hit, 저전력 idle", () => {
    expect(batteryCharacterState({ battery: 0, winner: false, hit: false })).toBe("lose");
    expect(batteryCharacterState({ battery: 10, winner: true, hit: false })).toBe("win");
    expect(batteryCharacterState({ battery: 4, winner: false, hit: true })).toBe("hit");
    expect(batteryCharacterState({ battery: 1, winner: false, hit: false })).toBe("idle");
  });
});

describe("상태 변화(batteryChanges)", () => {
  it("칸 변화량과 방전된 사람, 다른 판이면 비어 있다", () => {
    const g = make();
    const next = {
      ...g,
      players: g.players.map((p) => (p.playerId === A ? { ...p, battery: 7 } : p.playerId === B ? { ...p, battery: 0, eliminatedAt: 1 } : p)),
    };
    expect(batteryChanges(g, next)).toEqual({ deltas: { [A]: 2, [B]: -5 }, drained: [B] });
    expect(batteryChanges(null, next)).toEqual({ deltas: {}, drained: [] });
    expect(batteryChanges({ ...g, game: 0 }, next)).toEqual({ deltas: {}, drained: [] });
  });
});

describe("시작 카운트다운", () => {
  it("올림, 0 아래로 안 감", () => {
    expect(startCountdownSeconds(make(), 7_500)).toBe(3);
    expect(startCountdownSeconds(make(), 9_001)).toBe(1);
    expect(startCountdownSeconds(make(), 20_000)).toBe(0);
  });
});

describe("결과", () => {
  const ended = (): BatteryGame => {
    const g = make();
    return {
      ...g,
      players: g.players.map((p) => (p.playerId === A ? { ...p, battery: 10 } : p.playerId === C ? { ...p, battery: 0, eliminatedAt: 1, left: true, attackWord: null } : p)),
      winnerId: A,
      endReason: "full",
      endedAt: 50_000,
    };
  };
  it("순위표: 순위·이름·배터리·상태·타이틀", () => {
    const rows = resultRows(ended(), B);
    expect(rows.map((r) => [r.rank, r.playerId, r.status])).toEqual([
      [1, A, "battery"],
      [2, B, "battery"],
      [3, C, "left"],
    ]);
    expect(rows[0].title).toBe("완충 1등");
    expect(rows[1].isMe).toBe(true);
    expect(rows[2].name).toBe("철수(2)");
  });
  it("제목 한 줄", () => {
    expect(resultHeadline(ended(), A)).toBe("완충! 1등이에요");
    expect(resultHeadline(ended(), B)).toBe("철수님이 먼저 완충했어요");
    expect(resultHeadline({ ...ended(), endReason: "survival" }, B)).toBe("철수님이 최후의 1인이에요");
    expect(resultHeadline({ ...ended(), endReason: "timeout" }, A)).toBe("끝까지 버텼어요! 1등이에요");
    expect(resultHeadline({ ...ended(), winnerId: null, endReason: "wipeout" }, A)).toBe("모두 방전됐어요");
  });
  it("다시 하기 안내·대기실 안내·초대 링크", () => {
    expect(rematchHint({ isHost: true, canStart: true, asked: false })).toBe("");
    expect(rematchHint({ isHost: false, canStart: false, asked: true })).toContain("방장에게 알렸어요");
    expect(waitingHint({ seated: 1, isHost: true })).toContain("한 명 이상");
    expect(waitingHint({ seated: 2, isHost: false })).toContain("방장이 시작하면");
    expect(batteryInviteUrl("https://x.test/", "K7P2QX")).toBe("https://x.test/battery/K7P2QX");
  });
});

describe("연출할 행동(actionFx)", () => {
  const g = make();
  const act = (id: number, kind: "pickup" | "attack" | "drain") => ({
    id,
    kind,
    actorId: kind === "drain" ? null : A,
    targetId: kind === "attack" ? B : kind === "pickup" ? A : null,
    slotId: kind === "pickup" ? (0 as const) : null,
    delta: kind === "pickup" ? 1 : -1,
    batteryKind: kind === "pickup" ? ("normal" as const) : null,
    word: null,
    at: 1,
  });
  it("같은 판에서 lastAction 이 새로 바뀌었을 때만 그 행동", () => {
    const next = { ...g, version: 1, lastAction: act(1, "pickup") };
    expect(actionFx(g, next)).toEqual(next.lastAction);
    expect(actionFx(next, { ...next, version: 2 })).toBeNull();
  });
  it("처음 받은 상태(늦게 들어옴)·다른 판·행동 없음은 재생하지 않는다", () => {
    const next = { ...g, version: 1, lastAction: act(1, "attack") };
    expect(actionFx(null, next)).toBeNull();
    expect(actionFx({ ...g, game: 0 }, next)).toBeNull();
    expect(actionFx(g, g)).toBeNull();
  });
});
