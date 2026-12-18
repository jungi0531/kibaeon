import { describe, expect, it } from "vitest";
import { keycapClass, silentKeycapClass } from "./keycap-class";

describe("키캡 클래스", () => {
  it("기본 키캡은 .keycap(누르면 KeycapSound 가 키 소리를 낸다)", () => {
    expect(keycapClass("primary", "sm").split(" ")).toEqual(expect.arrayContaining(["keycap", "keycap-primary"]));
  });

  it("소리 없는 키캡은 같은 모양이지만 .keycap 이 아니다(직접 소리를 내는 버튼용)", () => {
    for (const variant of ["default", "primary"] as const) {
      const cls = silentKeycapClass(variant, "sm", "w-full");
      expect(cls).not.toMatch(/\bkeycap\b/);
      expect(cls.split(" ")).toContain("silentkey");
      expect(cls).toContain("w-full");
      expect(cls).toContain("focus-visible:outline");
    }
    expect(silentKeycapClass("primary").split(" ")).toContain("silentkey-primary");
    expect(silentKeycapClass("default").split(" ")).not.toContain("silentkey-primary");
  });
});
