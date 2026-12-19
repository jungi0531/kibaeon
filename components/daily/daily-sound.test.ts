import { beforeEach, describe, expect, it, vi } from "vitest";

const prepareStampSound = vi.fn(async () => {});
const prepareSound = vi.fn();
const pencilPrepare = vi.fn(async () => {});

vi.mock("@/lib/sound", () => ({
  getSoundPack: (id: string) => (id === "pencil" ? { prepare: pencilPrepare, play: vi.fn() } : undefined),
  getSoundSettings: () => ({ pack: "retro", volume: 0.3 }),
  playKeySound: vi.fn(),
  prepareSound,
  prepareStampSound,
}));

describe("필사 카드 소리 준비", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("연필 소리를 켰으면 연필 팩과 도장 샘플을 함께 준비한다", async () => {
    const { prepareTypingSound } = await import("./daily-sound");
    prepareTypingSound(true);
    expect(pencilPrepare).toHaveBeenCalledTimes(1);
    expect(prepareSound).not.toHaveBeenCalled();
    expect(prepareStampSound).toHaveBeenCalledTimes(1);
  });

  it("연필 소리가 꺼져 있으면 전역 팩과 도장 샘플을 준비한다", async () => {
    const { prepareTypingSound } = await import("./daily-sound");
    prepareTypingSound(false);
    expect(prepareSound).toHaveBeenCalledTimes(1);
    expect(pencilPrepare).not.toHaveBeenCalled();
    expect(prepareStampSound).toHaveBeenCalledTimes(1);
  });
});
