import { describe, expect, it } from "vitest";
import {
  CHARACTER_STATES,
  armTransform,
  eyesToShow,
  legTransform,
  motionPlan,
  poseForState,
  poseTransition,
  type CharacterState,
} from "./pose";

describe("poseForState: 상태 → 부위", () => {
  it("상태는 다섯 가지", () => {
    expect(CHARACTER_STATES).toEqual(["idle", "typing", "hit", "win", "lose"]);
  });

  it("기본: 뜬 눈, 팔 내림, 눈물 없음, 깜빡임 있음", () => {
    const p = poseForState("idle");
    expect(p).toMatchObject({ eyes: "open", arms: "rest", tear: false, blinks: true });
    expect(p.body).toEqual({ y: 0, rotate: 0, scaleX: 1, scaleY: 1 });
  });

  it("타이핑: 손을 앞으로 모으고 눈은 뜬 채 깜빡인다", () => {
    expect(poseForState("typing")).toMatchObject({ eyes: "open", arms: "typing", tear: false, blinks: true });
  });

  it("맞음: 어지러운 눈, 팔 허우적, 몸이 기운다", () => {
    const p = poseForState("hit");
    expect(p).toMatchObject({ eyes: "dizzy", arms: "flail", tear: false, blinks: false });
    expect(p.body.rotate).not.toBe(0);
    // 너무 크게 기울지 않게(부드럽게)
    expect(Math.abs(p.body.rotate)).toBeLessThanOrEqual(4);
  });

  it("승리: ^^ 눈, 만세", () => {
    expect(poseForState("win")).toMatchObject({ eyes: "happy", arms: "up", tear: false, blinks: false });
  });

  it("패배: 슬픈 눈, 축 늘어진 팔, 눈물 한 방울, 낮고 넓게 주저앉는다", () => {
    const p = poseForState("lose");
    expect(p).toMatchObject({ eyes: "sad", arms: "limp", tear: true, blinks: false });
    expect(p.body.scaleY).toBeLessThan(1);
    expect(p.body.scaleX).toBeGreaterThan(1);
    expect(p.body.y).toBeGreaterThan(0);
  });

  it("눈물은 패배에만", () => {
    const withTear = CHARACTER_STATES.filter((s) => poseForState(s).tear);
    expect(withTear).toEqual(["lose"]);
  });

  it("깜빡임은 뜬 눈 상태에만 켠다", () => {
    for (const s of CHARACTER_STATES) {
      const p = poseForState(s);
      if (p.blinks) expect(p.eyes).toBe("open");
    }
  });
});

describe("armTransform: 팔 자세(바깥쪽으로 드는 방향이 +)", () => {
  it("내린 팔은 제자리", () => {
    expect(armTransform("rest", "left")).toEqual({ rotate: 0, x: 0, y: 0, visible: true });
    expect(armTransform("rest", "right")).toEqual(armTransform("rest", "left"));
  });

  it("만세는 크게 들어 올리고 어깨도 위로", () => {
    for (const side of ["left", "right"] as const) {
      const t = armTransform("up", side);
      expect(t.rotate).toBeGreaterThan(90);
      expect(t.y).toBeLessThan(0);
    }
  });

  it("축 늘어진 팔은 몸쪽으로 붙고 조금 내려간다", () => {
    const t = armTransform("limp", "left");
    expect(t.rotate).toBeLessThan(0);
    expect(t.y).toBeGreaterThan(0);
  });

  it("허우적은 양팔이 바깥으로, 좌우가 살짝 다르다", () => {
    const l = armTransform("flail", "left");
    const r = armTransform("flail", "right");
    expect(l.rotate).toBeGreaterThan(20);
    expect(r.rotate).toBeGreaterThan(20);
    expect(l.rotate).not.toBe(r.rotate);
  });

  it("타이핑 중에는 뒤쪽 팔을 숨긴다(앞쪽 타이핑 팔로 바꿔 그린다)", () => {
    expect(armTransform("typing", "left").visible).toBe(false);
    expect(armTransform("typing", "right").visible).toBe(false);
  });
});

describe("legTransform", () => {
  it("기본은 제자리", () => {
    expect(legTransform("idle", "left")).toEqual({ rotate: 0 });
  });
  it("승리는 다리를 벌린다(바깥쪽 +)", () => {
    expect(legTransform("win", "left").rotate).toBeGreaterThan(0);
    expect(legTransform("win", "right").rotate).toBeGreaterThan(0);
  });
  it("맞음은 비틀거려 좌우가 다르다", () => {
    expect(legTransform("hit", "left").rotate).not.toBe(legTransform("hit", "right").rotate);
  });
});

describe("eyesToShow: 깜빡임 겹치기", () => {
  it("뜬 눈은 깜빡이는 동안 감은 선", () => {
    expect(eyesToShow("open", true)).toBe("blink");
    expect(eyesToShow("open", false)).toBe("open");
  });
  it("다른 눈은 깜빡임을 무시한다", () => {
    expect(eyesToShow("happy", true)).toBe("happy");
    expect(eyesToShow("sad", true)).toBe("sad");
    expect(eyesToShow("dizzy", true)).toBe("dizzy");
  });
});

describe("motionPlan: 어떤 움직임을 켤까", () => {
  const all: CharacterState[] = [...CHARACTER_STATES];

  it("동작 줄이기면 반복·튀기·흔들기·깜빡임이 모두 꺼진다", () => {
    for (const s of all) {
      expect(motionPlan(s, true)).toEqual({
        breathe: false,
        blink: false,
        tapBounce: false,
        shake: false,
        jump: false,
        hopLoop: false,
        tearSlide: false,
        dizzySpin: false,
      });
    }
  });

  it("기본은 숨쉬기 + 깜빡임만", () => {
    expect(motionPlan("idle", false)).toMatchObject({ breathe: true, blink: true, tapBounce: false, shake: false, jump: false });
  });

  it("타이핑은 탭 반동과 깜빡임", () => {
    expect(motionPlan("typing", false)).toMatchObject({ tapBounce: true, blink: true });
  });

  it("맞음은 흔들기 + 어지러움", () => {
    expect(motionPlan("hit", false)).toMatchObject({ shake: true, dizzySpin: true, breathe: false, blink: false });
  });

  it("승리는 점프 + 작은 깡충 반복", () => {
    expect(motionPlan("win", false)).toMatchObject({ jump: true, hopLoop: true });
  });

  it("패배는 눈물이 흐르고 느린 숨", () => {
    expect(motionPlan("lose", false)).toMatchObject({ tearSlide: true, breathe: true, blink: false });
  });

  it("깜빡임 여부는 자세의 blinks 와 같다", () => {
    for (const s of all) expect(motionPlan(s, false).blink).toBe(poseForState(s).blinks);
  });
});

describe("poseTransition", () => {
  it("보통은 스프링(살짝 튀도록 감쇠가 낮다)", () => {
    const t = poseTransition("body", false);
    expect(t.type).toBe("spring");
    if (t.type === "spring") {
      expect(t.stiffness).toBeGreaterThan(0);
      expect(t.damping).toBeGreaterThan(0);
    }
  });
  it("팔다리는 몸보다 덜 감쇠돼 따라오며 흔들린다(follow-through)", () => {
    const body = poseTransition("body", false);
    const limb = poseTransition("limb", false);
    if (body.type !== "spring" || limb.type !== "spring") throw new Error("spring 이어야 한다");
    expect(limb.damping / Math.sqrt(limb.stiffness)).toBeLessThan(body.damping / Math.sqrt(body.stiffness));
    expect(limb.delay ?? 0).toBeGreaterThan(body.delay ?? 0);
  });
  it("동작 줄이기면 짧은 페이드만(이동 없음)", () => {
    expect(poseTransition("body", true)).toEqual({ type: "tween", duration: 0 });
    expect(poseTransition("limb", true)).toEqual({ type: "tween", duration: 0 });
    expect(poseTransition("fade", true)).toEqual({ type: "tween", duration: 0.15 });
  });
});
