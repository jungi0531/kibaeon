import { describe, expect, it } from "vitest";
import { getSoundPack, getSynthAudioManager } from "./packs";

describe("getSynthAudioManager", () => {
  it("합성 팩(연필 등)이 함께 쓰는 그 컨텍스트 매니저를 돌려준다(새로 만들지 않는다)", () => {
    const manager = getSynthAudioManager();
    expect(getSynthAudioManager()).toBe(manager);
    for (const id of ["pencil", "cloud", "wood", "water", "pebble"]) {
      expect(getSoundPack(id)?.context).toBe(manager.context);
      expect(getSoundPack(id)?.unlock).toBe(manager.unlock);
    }
  });

  it("레트로 샘플 팩은 따로 쓴다", () => {
    expect(getSoundPack("retro")?.context).not.toBe(getSynthAudioManager().context);
  });
});
