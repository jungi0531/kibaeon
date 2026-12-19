import { describe, expect, it, vi } from "vitest";

const preloadStampSound = vi.fn(async () => {});
vi.mock("./stamp-sfx", () => ({ playStampSound: vi.fn(), preloadStampSound }));

describe("preloadSounds", () => {
  it("모든 팩과 함께 도장 샘플도 미리 받는다", async () => {
    const { preloadSounds, SOUND_PACKS } = await import("./index");
    const spies = SOUND_PACKS.map((p) => (p.preload ? vi.spyOn(p, "preload").mockResolvedValue() : null));
    preloadSounds();
    expect(preloadStampSound).toHaveBeenCalledTimes(1);
    for (const spy of spies) if (spy) expect(spy).toHaveBeenCalledTimes(1);
  });
});
