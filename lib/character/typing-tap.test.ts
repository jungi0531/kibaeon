import { describe, expect, it } from "vitest";
import { tapSide } from "./typing-tap";

describe("tapSide: 키 하나마다 번갈아 두드리는 팔", () => {
  it("첫 키는 왼팔, 다음은 오른팔, 계속 번갈아", () => {
    expect([1, 2, 3, 4, 5].map(tapSide)).toEqual(["left", "right", "left", "right", "left"]);
  });
  it("0 이하·소수·NaN 은 왼팔", () => {
    expect(tapSide(0)).toBe("left");
    expect(tapSide(-3)).toBe("left");
    expect(tapSide(Number.NaN)).toBe("left");
    expect(tapSide(2.7)).toBe("right");
  });
  it("아주 큰 수도 번갈아", () => {
    expect(tapSide(1_000_001)).toBe("left");
    expect(tapSide(1_000_002)).toBe("right");
  });
});
