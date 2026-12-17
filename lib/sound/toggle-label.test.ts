import { describe, expect, it } from "vitest";
import { soundToggleText } from "./toggle-label";

describe("soundToggleText", () => {
  it("켜져 있으면 켜짐", () => {
    expect(soundToggleText(true)).toBe("켜짐");
  });
  it("꺼져 있으면 꺼짐", () => {
    expect(soundToggleText(false)).toBe("꺼짐");
  });
});
