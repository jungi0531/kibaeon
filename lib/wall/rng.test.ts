import { describe, expect, it } from "vitest";
import { createRng, shuffle } from "./rng";

describe("rng", () => {
  it("같은 씨앗이면 같은 수열, 0 이상 1 미만", () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 20; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it("shuffle 은 원본을 바꾸지 않고 같은 원소를 모두 담는다", () => {
    const list = [1, 2, 3, 4, 5, 6];
    const out = shuffle(list, createRng(7));
    expect(list).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(list);
  });
  it("빈 배열·한 개짜리도 안전", () => {
    expect(shuffle([], createRng(1))).toEqual([]);
    expect(shuffle(["a"], createRng(1))).toEqual(["a"]);
  });
});
