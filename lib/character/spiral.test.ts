import { describe, expect, it } from "vitest";
import { spiralPath } from "./spiral";

const points = (d: string) =>
  [...d.matchAll(/[ML]\s*(-?[\d.]+)\s+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);

describe("spiralPath: 어지러운 눈 소용돌이", () => {
  it("가운데에서 시작해 반지름 끝에서 끝난다", () => {
    const d = spiralPath(100, 50, 20, 2.5);
    const ps = points(d);
    expect(d.startsWith("M100 50")).toBe(true);
    const [x, y] = ps.at(-1) ?? [0, 0];
    expect(Math.hypot(x - 100, y - 50)).toBeCloseTo(20, 0);
  });

  it("바퀴 수에 맞춰 점이 많아진다", () => {
    expect(points(spiralPath(0, 0, 10, 2)).length).toBeGreaterThan(points(spiralPath(0, 0, 10, 1)).length);
  });

  it("반지름은 계속 커진다", () => {
    const ps = points(spiralPath(0, 0, 30, 3));
    const r = ps.map(([x, y]) => Math.hypot(x, y));
    for (let i = 1; i < r.length; i++) expect(r[i]).toBeGreaterThanOrEqual(r[i - 1] - 0.11);
  });

  it("소수점 한 자리로 줄인다(서버·클라이언트 같은 문자열)", () => {
    expect(spiralPath(0, 0, 13.3333, 1.3)).not.toMatch(/\.\d{2,}/);
    expect(spiralPath(1, 2, 13, 2)).toBe(spiralPath(1, 2, 13, 2));
  });

  it("반지름이나 바퀴가 0 이하이면 빈 경로", () => {
    expect(spiralPath(0, 0, 0, 2)).toBe("");
    expect(spiralPath(0, 0, 10, 0)).toBe("");
    expect(spiralPath(0, 0, -1, -1)).toBe("");
  });
});
