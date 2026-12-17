import { describe, expect, it } from "vitest";
import { SKETCH_AMPLITUDE, SKETCH_RULE_AMPLITUDE, sketchRectPath, sketchRulePath } from "./sketch-path";

const coords = (d: string): number[] =>
  (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe("sketchRectPath", () => {
  it("빈 크기는 빈 경로", () => {
    expect(sketchRectPath(0, 100, 1)).toBe("");
    expect(sketchRectPath(100, 0, 1)).toBe("");
  });

  it("닫힌 곡선 경로이고 같은 seed 면 항상 같다", () => {
    const d = sketchRectPath(300, 200, 7);
    expect(d.startsWith("M")).toBe(true);
    expect(d).toContain("C");
    expect(d.trim().endsWith("Z")).toBe(true);
    expect(sketchRectPath(300, 200, 7)).toBe(d);
    expect(sketchRectPath(300, 200, 8)).not.toBe(d);
  });

  it("좌표는 모두 유한하고 흔들림 폭(진폭 + 여유) 안에 머문다", () => {
    const margin = 6;
    const pts = coords(sketchRectPath(300, 200, 3, { margin }));
    expect(pts.length).toBeGreaterThan(20);
    for (let i = 0; i < pts.length; i += 2) {
      expect(Number.isFinite(pts[i])).toBe(true);
      expect(pts[i]).toBeGreaterThanOrEqual(-1);
      expect(pts[i]).toBeLessThanOrEqual(309);
      expect(pts[i + 1]).toBeGreaterThanOrEqual(-1);
      expect(pts[i + 1]).toBeLessThanOrEqual(209);
    }
  });

  it("완전히 곧은 선이 아니라 살짝 흔들린다", () => {
    // 위쪽 변(모서리 반경 바깥) 구간의 y 값이 한 값으로 고정되지 않는다
    const d = sketchRectPath(400, 300, 5, { margin: 6 });
    const ys = new Set<number>();
    const tokens = d.split(/(?=[MC])/);
    for (const t of tokens) {
      const n = coords(t);
      for (let i = 0; i < n.length; i += 2) {
        if (n[i] > 40 && n[i] < 360 && n[i + 1] < 12) ys.add(Math.round(n[i + 1] * 10));
      }
    }
    expect(ys.size).toBeGreaterThan(2);
  });

  it("반지름이 작은 도형에서도 깨지지 않는다", () => {
    const d = sketchRectPath(12, 8, 1);
    expect(d.length).toBeGreaterThan(0);
    expect(coords(d).every(Number.isFinite)).toBe(true);
  });
});

describe("sketchRulePath", () => {
  it("가로로 이어지는 곡선이고 같은 seed 면 같다", () => {
    const d = sketchRulePath(500, 2);
    expect(d.startsWith("M0")).toBe(true);
    expect(d).toContain("C");
    expect(sketchRulePath(500, 2)).toBe(d);
  });

  it("폭이 0 이하면 빈 경로", () => {
    expect(sketchRulePath(0, 1)).toBe("");
  });
});

describe("흔들림 폭(연필처럼 은은하게)", () => {
  it("기본 진폭은 0.8px 이하", () => {
    expect(SKETCH_AMPLITUDE).toBeLessThanOrEqual(0.8);
    expect(SKETCH_RULE_AMPLITUDE).toBeLessThanOrEqual(0.8);
  });

  it("패널 위쪽 변은 곧은 선에서 진폭만큼만 벗어난다", () => {
    const margin = 6;
    for (const seed of [1, 2, 3, 42, 99]) {
      const n = coords(sketchRectPath(400, 300, seed, { margin }));
      for (let i = 0; i < n.length; i += 2) {
        if (n[i] > 40 && n[i] < 360 && n[i + 1] < 12) expect(Math.abs(n[i + 1] - margin)).toBeLessThanOrEqual(SKETCH_AMPLITUDE + 0.15);
      }
    }
  });

  it("가로줄도 가운데에서 진폭만큼만 벗어난다", () => {
    for (const seed of [1, 5, 77]) {
      const n = coords(sketchRulePath(600, seed, 4));
      for (let i = 1; i < n.length; i += 2) expect(Math.abs(n[i] - 4)).toBeLessThanOrEqual(SKETCH_RULE_AMPLITUDE + 0.15);
    }
  });
});
