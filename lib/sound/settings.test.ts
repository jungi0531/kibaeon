import { describe, expect, it } from "vitest";
import { OFF, SOUND_PACKS, getSoundPack } from "./packs";
import { DEFAULT_SOUND_SETTINGS, getSoundSettings, parseSoundSettings, toggledPack, volumePercent, withVolumePercent } from "./settings";

describe("사운드팩", () => {
  it("retro 팩이 있고 id·label·play 를 갖는다", () => {
    const retro = getSoundPack("retro");
    expect(retro?.label).toBe("레트로");
    expect(typeof retro?.play).toBe("function");
    expect(getSoundPack(OFF)).toBeUndefined();
  });

  it("팩 id 는 중복 없고 off 와 겹치지 않는다", () => {
    const ids = SOUND_PACKS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(OFF);
  });

  it("SSR(window 없음)에서 재생해도 오류 없음", () => {
    expect(() => getSoundPack("retro")?.play(0.5)).not.toThrow();
  });
});

describe("parseSoundSettings", () => {
  it("값 없음·깨진 JSON·배열은 기본값", () => {
    expect(parseSoundSettings(null)).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(parseSoundSettings("{oops")).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(parseSoundSettings("null")).toEqual(DEFAULT_SOUND_SETTINGS);
  });

  it("저장된 값 복원", () => {
    expect(parseSoundSettings(JSON.stringify({ pack: "off", volume: 0.5 }))).toEqual({ pack: "off", volume: 0.5 });
    expect(parseSoundSettings(JSON.stringify({ pack: "retro", volume: 1 }))).toEqual({ pack: "retro", volume: 1 });
  });

  it("모르는 팩은 기본 팩, 볼륨은 0~1로 자름", () => {
    expect(parseSoundSettings(JSON.stringify({ pack: "laser", volume: 3 }))).toEqual({
      pack: DEFAULT_SOUND_SETTINGS.pack,
      volume: 1,
    });
    expect(parseSoundSettings(JSON.stringify({ pack: "off", volume: -1 })).volume).toBe(0);
    expect(parseSoundSettings(JSON.stringify({ pack: "off", volume: "x" })).volume).toBe(DEFAULT_SOUND_SETTINGS.volume);
  });

  it("서버에서는 기본값", () => {
    expect(getSoundSettings()).toEqual(DEFAULT_SOUND_SETTINGS);
  });
});

describe("toggledPack", () => {
  it("켜짐 ↔ 꺼짐", () => {
    expect(toggledPack({ pack: "retro", volume: 0.3 })).toBe(OFF);
    expect(toggledPack({ pack: OFF, volume: 0.3 })).toBe(DEFAULT_SOUND_SETTINGS.pack);
  });
});

describe("음량 (설정 창 슬라이더: 0~100%)", () => {
  const base = { pack: DEFAULT_SOUND_SETTINGS.pack, volume: 0.3 };

  it("설정 → 퍼센트(반올림)", () => {
    expect(volumePercent(base)).toBe(30);
    expect(volumePercent({ ...base, volume: 0 })).toBe(0);
    expect(volumePercent({ ...base, volume: 1 })).toBe(100);
    expect(volumePercent({ ...base, volume: 0.336 })).toBe(34);
  });

  it("퍼센트 → 설정(팩은 그대로, 0~100으로 자름)", () => {
    expect(withVolumePercent(base, 55)).toEqual({ pack: base.pack, volume: 0.55 });
    expect(withVolumePercent(base, 0)).toEqual({ pack: base.pack, volume: 0 });
    expect(withVolumePercent(base, 100)).toEqual({ pack: base.pack, volume: 1 });
    expect(withVolumePercent(base, 150).volume).toBe(1);
    expect(withVolumePercent(base, -5).volume).toBe(0);
    expect(withVolumePercent({ pack: OFF, volume: 0.3 }, 70)).toEqual({ pack: OFF, volume: 0.7 });
  });

  it("숫자가 아니면(빈 슬라이더 값 등) 그대로", () => {
    expect(withVolumePercent(base, Number.NaN)).toBe(base);
    expect(withVolumePercent(base, Number.POSITIVE_INFINITY)).toBe(base);
  });
});
