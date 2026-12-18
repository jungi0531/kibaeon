import { describe, expect, it } from "vitest";
import {
  CARRY_MS,
  DASH_MS,
  HITSTOP_MS,
  IDLE_ACTOR,
  KNOCK_MS,
  PENDING_MAX_MS,
  RETURN_MS,
  actorDeadline,
  actorPlacement,
  nextActorsDeadline,
  stepActors,
  tickActors,
  stepActor,
  tickActor,
  type Actor,
  type ActorEvent,
} from "./actor";
import { APPROACH_CAP, IMPACT_T } from "./arena";
import type { IntentTarget } from "./intent";

const ATK: IntentTarget = { kind: "attack", targetId: "bbbb-0002" };
const FLOOR: IntentTarget = { kind: "floor", slotId: 0, spawnId: 3 };

const run = (events: [ActorEvent, number][], from: Actor = IDLE_ACTOR): Actor => events.reduce((a, [e, t]) => stepActor(a, e, t), from);

describe("캐릭터 상태 머신 — 입력 중", () => {
  it("idle → approaching(목표 + 진행률), 위치는 68% 캡 안", () => {
    const a = stepActor(IDLE_ACTOR, { type: "intent", intent: { target: ATK, progress: 0.5 } }, 0);
    expect(a.mode).toBe("approaching");
    expect(actorPlacement(a)).toEqual({ target: ATK, t: 0.5 * APPROACH_CAP });
    const full = stepActor(a, { type: "intent", intent: { target: ATK, progress: 1 } }, 10);
    expect(actorPlacement(full).t).toBe(APPROACH_CAP);
  });

  it("입력 비움·틀림(목표 없음) → returning → 시간이 지나면 idle", () => {
    const a = run([
      [{ type: "intent", intent: { target: ATK, progress: 0.5 } }, 0],
      [{ type: "intent", intent: null }, 100],
    ]);
    expect(a.mode).toBe("returning");
    expect(actorPlacement(a).t).toBe(0);
    expect(actorDeadline(a)).toBe(100 + RETURN_MS);
    expect(tickActor(a, 100 + RETURN_MS - 1).mode).toBe("returning");
    expect(tickActor(a, 100 + RETURN_MS).mode).toBe("idle");
  });

  it("idle 에서 목표 없음 intent 는 그대로(같은 객체)", () => {
    expect(stepActor(IDLE_ACTOR, { type: "intent", intent: null }, 0)).toBe(IDLE_ACTOR);
  });

  it("복귀 중 새 입력이 오면 복귀를 끊고 바로 새 목표로", () => {
    const a = run([
      [{ type: "intent", intent: { target: ATK, progress: 0.5 } }, 0],
      [{ type: "intent", intent: null }, 100],
      [{ type: "intent", intent: { target: FLOOR, progress: 0.2 } }, 150],
    ]);
    expect(a.mode).toBe("approaching");
    expect(a.target).toEqual(FLOOR);
  });
});

describe("제출 → 돌진 → 임팩트", () => {
  it("dash(바닥, 결과 모름): 임팩트 지점(100%)까지 돌진, 확정(pickup) 되면 carrying → idle", () => {
    let a = stepActor(IDLE_ACTOR, { type: "dash", target: FLOOR, outcome: "pending" }, 0);
    expect(a.mode).toBe("dashing");
    expect(actorPlacement(a)).toEqual({ target: FLOOR, t: IMPACT_T.floor });
    expect(actorDeadline(a)).toBe(DASH_MS);
    a = tickActor(a, DASH_MS); // 도착했지만 아직 결과 모름 → 임팩트 지점에서 잠깐 기다림
    expect(a.mode).toBe("dashing");
    a = stepActor(a, { type: "confirm", target: FLOOR, outcome: "pickup" }, DASH_MS + 40);
    expect(a.mode).toBe("carrying");
    expect(actorPlacement(a).t).toBe(0);
    expect(tickActor(a, DASH_MS + 40 + CARRY_MS).mode).toBe("idle");
  });

  it("돌진 도중 확정되면 돌진을 마친 뒤 바로 다음 단계", () => {
    let a = stepActor(IDLE_ACTOR, { type: "dash", target: ATK, outcome: "pending" }, 0);
    a = stepActor(a, { type: "confirm", target: ATK, outcome: "attack" }, 30);
    expect(a.mode).toBe("dashing");
    expect(actorDeadline(a)).toBe(DASH_MS);
    a = tickActor(a, DASH_MS);
    expect(a.mode).toBe("bumping");
    expect(actorPlacement(a)).toEqual({ target: ATK, t: IMPACT_T.attack });
    expect(actorDeadline(a)).toBeGreaterThanOrEqual(DASH_MS + HITSTOP_MS);
    a = tickActor(a, actorDeadline(a) as number);
    expect(a.mode).toBe("returning");
    expect(tickActor(a, actorDeadline(a) as number).mode).toBe("idle");
  });

  it("남의 확정 행동(confirm, 돌진 중 아님): 바로 결과를 아는 돌진부터 재생", () => {
    const a = stepActor(IDLE_ACTOR, { type: "confirm", target: ATK, outcome: "attack" }, 0);
    expect(a.mode).toBe("dashing");
    expect(tickActor(a, DASH_MS).mode).toBe("bumping");
  });

  it("거절(채감·늦음): 임팩트 없이 머쓱하게 복귀", () => {
    let a = stepActor(IDLE_ACTOR, { type: "dash", target: FLOOR, outcome: "pending" }, 0);
    a = stepActor(a, { type: "reject" }, 80);
    expect(a.mode).toBe("returning");
    expect(actorPlacement(a).t).toBe(0);
  });

  it("결과가 끝내 오지 않으면 PENDING_MAX_MS 뒤 복귀", () => {
    let a = stepActor(IDLE_ACTOR, { type: "dash", target: FLOOR, outcome: "pending" }, 0);
    a = tickActor(a, DASH_MS);
    expect(actorDeadline(a)).toBe(DASH_MS + PENDING_MAX_MS);
    a = tickActor(a, DASH_MS + PENDING_MAX_MS);
    expect(a.mode).toBe("returning");
  });

  it("돌진·운반 중 들어온 입력은 1개만 기억했다가 끝나면 바로 그 목표로(입력은 막지 않는다)", () => {
    let a = stepActor(IDLE_ACTOR, { type: "confirm", target: FLOOR, outcome: "pickup" }, 0);
    a = stepActor(a, { type: "intent", intent: { target: ATK, progress: 0.2 } }, 10);
    a = stepActor(a, { type: "intent", intent: { target: ATK, progress: 0.4 } }, 20);
    expect(a.mode).toBe("dashing");
    a = tickActor(a, DASH_MS);
    expect(a.mode).toBe("carrying");
    a = tickActor(a, DASH_MS + CARRY_MS);
    expect(a.mode).toBe("approaching");
    expect(actorPlacement(a)).toEqual({ target: ATK, t: 0.4 * APPROACH_CAP });
  });

  it("결과 확정이 다른 목표면 그 목표로 다시 돌진(로컬 예측과 다를 때)", () => {
    let a = stepActor(IDLE_ACTOR, { type: "dash", target: FLOOR, outcome: "pending" }, 0);
    a = stepActor(a, { type: "confirm", target: ATK, outcome: "attack" }, 20);
    expect(a.target).toEqual(ATK);
    expect(a.mode).toBe("dashing");
  });
});

describe("피격·방전", () => {
  it("knock: 짧게 knocked 뒤 하던 입력(목표)이 있으면 approaching, 없으면 idle", () => {
    let a = stepActor(IDLE_ACTOR, { type: "intent", intent: { target: FLOOR, progress: 0.4 } }, 0);
    a = stepActor(a, { type: "knock" }, 10);
    expect(a.mode).toBe("knocked");
    expect(actorDeadline(a)).toBe(10 + KNOCK_MS);
    expect(tickActor(a, 10 + KNOCK_MS).mode).toBe("approaching");
    const b = stepActor(IDLE_ACTOR, { type: "knock" }, 0);
    expect(tickActor(b, KNOCK_MS).mode).toBe("idle");
  });

  it("방전(power off)은 무엇보다 우선하고 그 뒤 입력·피격·돌진은 무시, 살아나면(새 판) idle", () => {
    const off = stepActor(stepActor(IDLE_ACTOR, { type: "intent", intent: { target: ATK, progress: 0.5 } }, 0), { type: "power", alive: false }, 5);
    expect(off.mode).toBe("poweroff");
    expect(actorPlacement(off)).toEqual({ target: null, t: 0 });
    expect(stepActor(off, { type: "intent", intent: { target: ATK, progress: 0.5 } }, 6)).toBe(off);
    expect(stepActor(off, { type: "knock" }, 6)).toBe(off);
    expect(stepActor(off, { type: "confirm", target: ATK, outcome: "attack" }, 6)).toBe(off);
    expect(actorDeadline(off)).toBeNull();
    expect(stepActor(off, { type: "power", alive: true }, 7).mode).toBe("idle");
    expect(stepActor(IDLE_ACTOR, { type: "power", alive: true }, 7)).toBe(IDLE_ACTOR);
  });

  it("reset 은 언제나 idle", () => {
    const a = stepActor(IDLE_ACTOR, { type: "confirm", target: ATK, outcome: "attack" }, 0);
    expect(stepActor(a, { type: "reset" }, 1)).toEqual(IDLE_ACTOR);
  });

  it("tick: 마감 전이거나 마감 없는 상태는 같은 객체", () => {
    const a = stepActor(IDLE_ACTOR, { type: "intent", intent: { target: ATK, progress: 0.5 } }, 0);
    expect(tickActor(a, 99_999)).toBe(a);
    const d = stepActor(IDLE_ACTOR, { type: "confirm", target: ATK, outcome: "attack" }, 0);
    expect(tickActor(d, DASH_MS - 1)).toBe(d);
  });
});

describe("여러 캐릭터(stepActors / tickActors / nextActorsDeadline)", () => {
  it("없는 사람은 IDLE 에서 시작, 바뀐 게 없으면 같은 객체", () => {
    const m0 = {};
    const m1 = stepActors(m0, "p1", { type: "intent", intent: { target: ATK, progress: 0.5 } }, 0);
    expect(m1.p1.mode).toBe("approaching");
    expect(stepActors(m1, "p1", { type: "intent", intent: { target: ATK, progress: 0.5 } }, 5)).toBe(m1);
    expect(stepActors(m0, "p2", { type: "intent", intent: null }, 0)).toBe(m0);
  });
  it("tickActors: 마감이 지난 캐릭터만 넘기고, 다음 마감은 가장 이른 것", () => {
    let m = stepActors({}, "p1", { type: "confirm", target: ATK, outcome: "attack" }, 0);
    m = stepActors(m, "p2", { type: "knock" }, 100);
    expect(nextActorsDeadline(m)).toBe(DASH_MS);
    expect(tickActors(m, DASH_MS - 1)).toBe(m);
    const t = tickActors(m, DASH_MS);
    expect(t.p1.mode).toBe("bumping");
    expect(t.p2).toBe(m.p2);
    expect(nextActorsDeadline({})).toBeNull();
  });
});
