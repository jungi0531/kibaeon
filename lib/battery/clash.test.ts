import { describe, expect, it } from "vitest";
import { IDLE_ACTOR, stepActor, type Actor } from "./actor";
import { IMPACT_T, arenaLayout, lerpPoint, type SeatMap } from "./arena";
import {
  CLASH_RECOIL,
  CLASH_WINDOW_MS,
  attackAimFor,
  findMutualAttack,
  poseOf,
  resolveAim,
  type AttackAim,
} from "./clash";
import type { ActionRecord } from "./engine";

const A = "aaaa-0001";
const B = "bbbb-0002";
const C = "cccc-0003";
const layout = arenaLayout(2, "desktop");
const seats: SeatMap = { me: A, opponents: [B, C] };
const home = { [A]: layout.me, [B]: layout.opponents[0], [C]: layout.opponents[1] } as Record<string, { x: number; y: number }>;

const attack = (seq: number, actorId: string, targetId: string, at: number): ActionRecord => ({
  seq, kind: "attack", actorId, targetId, slotId: null, delta: -1, batteryKind: null, word: "사과", at,
});

const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

describe("findMutualAttack (동시 맞공격 찾기)", () => {
  it("서로 상대를 친 공격이 창 안에 있으면 상대 공격을 돌려준다", () => {
    const ab = attack(1, A, B, 1000);
    const ba = attack(2, B, A, 1000 + CLASH_WINDOW_MS - 50);
    expect(findMutualAttack([ab, ba], ab)).toEqual(ba);
    expect(findMutualAttack([ab, ba], ba)).toEqual(ab);
  });

  it("창보다 멀거나, 서로가 아니거나, 다른 상대면 null", () => {
    const ab = attack(1, A, B, 1000);
    expect(findMutualAttack([ab, attack(2, B, A, 1000 + CLASH_WINDOW_MS + 1)], ab)).toBeNull();
    expect(findMutualAttack([ab, attack(2, B, C, 1050)], ab)).toBeNull();
    expect(findMutualAttack([ab, attack(2, C, A, 1050)], ab)).toBeNull();
    expect(findMutualAttack([ab], ab)).toBeNull();
  });

  it("창은 450~600ms", () => {
    expect(CLASH_WINDOW_MS).toBeGreaterThanOrEqual(450);
    expect(CLASH_WINDOW_MS).toBeLessThanOrEqual(600);
  });
});

describe("attackAimFor (공격 도착 지점 정하기)", () => {
  it("상대가 제자리면 기존처럼 상대 좌석(seat)", () => {
    const aim = attackAimFor({ attackerId: A, victimId: B, actors: {}, recent: [], action: null });
    expect(aim).toEqual({ kind: "seat" });
  });

  it("상대가 바닥 배터리를 먹으러 다가가 있으면 발사 시점의 상대 위치(moving)", () => {
    const victim = stepActor(IDLE_ACTOR, { type: "intent", intent: { target: { kind: "floor", slotId: 0, spawnId: 1 }, progress: 0.8 } }, 0);
    const aim = attackAimFor({ attackerId: A, victimId: B, actors: { [B]: victim }, recent: [], action: null });
    expect(aim.kind).toBe("moving");
    if (aim.kind !== "moving") throw new Error("moving");
    const p = resolveAim(layout, seats, A, aim, false);
    const expected = lerpPoint(home[B], layout.slots[0], 0.8 * 0.68);
    expect(p.impact.x).toBeCloseTo(expected.x);
    expect(p.impact.y).toBeCloseTo(expected.y);
    // 공격자는 상대 현재 위치 바로 앞(반지름만큼 앞)에서 멈춘다
    const stop = lerpPoint(home[A], expected, IMPACT_T.attack);
    expect(p.stop.x).toBeCloseTo(stop.x);
    expect(p.stop.y).toBeCloseTo(stop.y);
  });

  it("돌진 중(바닥으로) 상대도 그 순간의 위치를 노린다", () => {
    const victim = stepActor(IDLE_ACTOR, { type: "dash", target: { kind: "floor", slotId: 1, spawnId: 2 }, outcome: "pending" }, 0);
    const aim = attackAimFor({ attackerId: A, victimId: B, actors: { [B]: victim }, recent: [], action: null });
    expect(aim.kind).toBe("moving");
  });

  it("서로 친 공격이면 clash, 두 캐릭터는 가운데에서 마주 보고 부딪힌다", () => {
    const ab = attack(1, A, B, 1000);
    const ba = attack(2, B, A, 1100);
    const aimA = attackAimFor({ attackerId: A, victimId: B, actors: {}, recent: [ab, ba], action: ab });
    const aimB = attackAimFor({ attackerId: B, victimId: A, actors: {}, recent: [ab, ba], action: ba });
    expect(aimA.kind).toBe("clash");
    expect(aimB.kind).toBe("clash");
    const ra = resolveAim(layout, seats, A, aimA, false);
    const rb = resolveAim(layout, seats, B, aimB, false);
    const mid = lerpPoint(home[A], home[B], 0.5);
    expect(ra.impact.x).toBeCloseTo(mid.x);
    expect(ra.impact.y).toBeCloseTo(mid.y);
    expect(rb.impact.x).toBeCloseTo(mid.x);
    // 각자 중간보다 자기 쪽에 서고, 둘 사이 간격은 평소 공격 간격과 같다
    expect(dist(ra.stop, home[A])).toBeLessThan(dist(mid, home[A]) + 1e-9);
    expect(dist(rb.stop, home[B])).toBeLessThan(dist(mid, home[B]) + 1e-9);
    expect(dist(ra.stop, rb.stop)).toBeCloseTo(dist(home[A], home[B]) * (1 - IMPACT_T.attack));
  });

  it("clash 뒤 튕김(recoil)은 각자 자기 좌석 쪽으로 물러난다", () => {
    const ab = attack(1, A, B, 1000);
    const ba = attack(2, B, A, 1100);
    const aimA = attackAimFor({ attackerId: A, victimId: B, actors: {}, recent: [ab, ba], action: ab });
    const stop = resolveAim(layout, seats, A, aimA, false).stop;
    const back = resolveAim(layout, seats, A, aimA, true).stop;
    expect(CLASH_RECOIL).toBeGreaterThan(0);
    expect(dist(back, home[A])).toBeLessThan(dist(stop, home[A]));
  });

  it("일반 공격의 도착 지점은 기존 IMPACT_T 와 같다", () => {
    const seat: AttackAim = { kind: "seat" };
    const r = resolveAim(layout, seats, A, seat, false, B);
    const expected = lerpPoint(home[A], home[B], IMPACT_T.attack);
    expect(r.stop.x).toBeCloseTo(expected.x);
    expect(r.stop.y).toBeCloseTo(expected.y);
    expect(r.impact).toEqual(home[B]);
  });
});

describe("poseOf", () => {
  it("idle 은 좌석(t=0), 고정 목표는 그대로", () => {
    expect(poseOf(B, IDLE_ACTOR)).toEqual({ playerId: B, target: null, t: 0, aim: null });
    const a: Actor = stepActor(IDLE_ACTOR, { type: "intent", intent: { target: { kind: "attack", targetId: A }, progress: 1 } }, 0);
    expect(poseOf(B, a).t).toBeCloseTo(0.68);
  });
});
