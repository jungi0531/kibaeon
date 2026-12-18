import { describe, expect, it } from "vitest";
import { waveFillPath, wavePath } from "./wave";

describe("손그림 물결 경로", () => {
  it("같은 seed 면 같은 모양, 다르면 결이 다르다", () => {
    expect(wavePath(1)).toBe(wavePath(1));
    expect(wavePath(1)).not.toBe(wavePath(2));
  });
  it("가로 0~400 을 8개 곡선으로 잇는다(끝은 400)", () => {
    const d = wavePath(0);
    expect(d.startsWith("M0 12")).toBe(true);
    expect(d.match(/C/g)).toHaveLength(8);
    expect(d.endsWith("400 12")).toBe(true);
  });
  it("음수 seed 도 0~24 안에서 그린다", () => {
    const ys = (wavePath(-3).match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 1);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(24);
    }
  });
});

describe("물 채움 경로", () => {
  it("물결 아래를 바닥까지 닫는다", () => {
    expect(waveFillPath(2)).toBe(`${wavePath(2)} L400 24 L0 24 Z`);
  });
});
