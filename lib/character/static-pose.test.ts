import { describe, expect, it } from "vitest";
import { pivotTransform, staticPose } from "./static-pose";

describe("pivotTransform (Motion 자세 → SVG transform 속성)", () => {
  it("움직임이 없으면 빈 문자열", () => {
    expect(pivotTransform({}, { x: 10, y: 20 })).toBe("");
    expect(pivotTransform({ x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1 }, { x: 10, y: 20 })).toBe("");
  });
  it("이동만", () => {
    expect(pivotTransform({ x: 3, y: -4 }, { x: 10, y: 20 })).toBe("translate(3 -4)");
  });
  it("회전·크기는 기준점 둘레로(이동 → 회전 → 크기, CSS 순서와 같게)", () => {
    expect(pivotTransform({ y: 8, rotate: 5, scaleX: 1.5, scaleY: 0.5 }, { x: 10, y: 20 })).toBe(
      "translate(0 8) translate(10 20) rotate(5) scale(1.5 0.5) translate(-10 -20)",
    );
  });
  it("기준점은 회전 뒤에도 제자리", () => {
    // rotate(90) 둘레 (10,20): 기준점 자체는 움직이지 않는다
    const t = pivotTransform({ rotate: 90 }, { x: 10, y: 20 });
    expect(t).toBe("translate(10 20) rotate(90) translate(-10 -20)");
  });
});

describe("staticPose (정지 그림 자세)", () => {
  it("이김: 웃는 눈, 팔 위로, 눈물 없음", () => {
    const p = staticPose("win");
    expect(p.eyes).toBe("happy");
    expect(p.tear).toBe(false);
    expect(p.arms.left).toMatchObject({ rotate: 96, visible: true });
    expect(p.typingArms).toBe(false);
  });
  it("짐: 슬픈 눈, 눈물, 몸이 눌림", () => {
    const p = staticPose("lose");
    expect(p.eyes).toBe("sad");
    expect(p.tear).toBe(true);
    expect(p.body.scaleY).toBeLessThan(1);
  });
  it("가만히: 뜬 눈(깜빡임 없음)", () => {
    expect(staticPose("idle").eyes).toBe("open");
  });
  it("타이핑: 뒤쪽 팔은 숨기고 앞쪽 타이핑 팔", () => {
    const p = staticPose("typing");
    expect(p.typingArms).toBe(true);
    expect(p.arms.left.visible).toBe(false);
  });
});
