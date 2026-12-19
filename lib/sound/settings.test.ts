import { afterEach, describe, expect, it, vi } from "vitest";
import { OFF, SOUND_PACKS, getSoundPack } from "./packs";
import {
  DEFAULT_SOUND_SETTINGS,
  LAST_PACK_STORAGE_KEY,
  STORAGE_KEY,
  getLastSoundPack,
  getSoundSettings,
  lastPackToRemember,
  parseLastPack,
  parseSoundSettings,
  rememberablePack,
  setSoundSettings,
  toggleSoundSettings,
  toggledPack,
  volumePercent,
  withVolumePercent,
} from "./settings";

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

  it("다시 켤 때 직전에 골라 둔 타건음으로 돌아간다", () => {
    expect(toggledPack({ pack: OFF, volume: 0.3 }, "pencil")).toBe("pencil");
    expect(toggledPack({ pack: OFF, volume: 0.3 }, "water")).toBe("water");
    expect(toggledPack({ pack: "pencil", volume: 0.3 }, "water")).toBe(OFF);
  });

  it("기억한 값이 깨졌거나 모르는 팩·off 면 기본(레트로)", () => {
    expect(toggledPack({ pack: OFF, volume: 0.3 }, "laser")).toBe("retro");
    expect(toggledPack({ pack: OFF, volume: 0.3 }, OFF)).toBe("retro");
    expect(toggledPack({ pack: OFF, volume: 0.3 }, "")).toBe("retro");
  });
});

describe("직전 타건음 기억", () => {
  it("parseLastPack: 등록된 팩만, 아니면 레트로", () => {
    expect(parseLastPack("pencil")).toBe("pencil");
    expect(parseLastPack("retro")).toBe("retro");
    expect(parseLastPack(null)).toBe("retro");
    expect(parseLastPack("off")).toBe("retro");
    expect(parseLastPack("laser")).toBe("retro");
    expect(parseLastPack('{"pack":"wood"}')).toBe("retro");
  });

  it("rememberablePack: 켜진 실제 팩만 기억한다", () => {
    expect(rememberablePack({ pack: "wood", volume: 0.5 })).toBe("wood");
    expect(rememberablePack({ pack: OFF, volume: 0.5 })).toBeNull();
    expect(rememberablePack({ pack: "laser", volume: 0.5 })).toBeNull();
  });

  it("lastPackToRemember: 새 설정이 실제 팩이면 그 팩, 끄는 중이면 끄기 직전 팩", () => {
    expect(lastPackToRemember({ pack: "retro", volume: 0.3 }, { pack: "wood", volume: 0.3 })).toBe("wood");
    expect(lastPackToRemember({ pack: "cloud", volume: 0.3 }, { pack: OFF, volume: 0.3 })).toBe("cloud");
    expect(lastPackToRemember({ pack: OFF, volume: 0.3 }, { pack: OFF, volume: 0.3 })).toBeNull();
    expect(lastPackToRemember({ pack: OFF, volume: 0.3 }, { pack: "water", volume: 0.3 })).toBe("water");
    expect(lastPackToRemember({ pack: "laser", volume: 0.3 }, { pack: OFF, volume: 0.3 })).toBeNull();
  });

  it("toggleSoundSettings: 음량은 그대로 두고 팩만 끄고 켠다", () => {
    expect(toggleSoundSettings({ pack: "pebble", volume: 0.4 }, "pebble")).toEqual({ pack: OFF, volume: 0.4 });
    expect(toggleSoundSettings({ pack: OFF, volume: 0.4 }, "pebble")).toEqual({ pack: "pebble", volume: 0.4 });
  });

  it("서버에서는 기본(레트로)", () => {
    expect(getLastSoundPack()).toBe("retro");
  });

  describe("브라우저 저장소", () => {
    const stubStorage = () => {
      const store = new Map<string, string>();
      vi.stubGlobal("window", {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
        },
        addEventListener: () => {},
        removeEventListener: () => {},
      });
      return store;
    };
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("팩을 고르면 기존 스키마(pack, volume)는 그대로 저장하고 직전 팩은 따로 기억한다", () => {
      const store = stubStorage();
      setSoundSettings({ pack: "pencil", volume: 0.5 });
      expect(JSON.parse(store.get(STORAGE_KEY) ?? "")).toEqual({ pack: "pencil", volume: 0.5 });
      expect(store.get(LAST_PACK_STORAGE_KEY)).toBe("pencil");
      expect(getLastSoundPack()).toBe("pencil");
    });

    it("끄면(off) 직전 팩 기억은 지우지 않는다 → 다시 켜면 그 팩", () => {
      stubStorage();
      setSoundSettings({ pack: "water", volume: 0.5 });
      setSoundSettings({ pack: OFF, volume: 0.5 });
      expect(getSoundSettings().pack).toBe(OFF);
      expect(getLastSoundPack()).toBe("water");
      setSoundSettings(toggleSoundSettings(getSoundSettings(), getLastSoundPack()));
      expect(getSoundSettings()).toEqual({ pack: "water", volume: 0.5 });
    });

    it("기억이 없던 옛 사용자(꺼진 채 저장)는 레트로로 켜진다", () => {
      const store = stubStorage();
      store.set(STORAGE_KEY, JSON.stringify({ pack: OFF, volume: 0.2 }));
      expect(toggleSoundSettings(getSoundSettings(), getLastSoundPack())).toEqual({ pack: "retro", volume: 0.2 });
    });

    it("직전 팩 기억이 없던 옛 사용자(구름으로 저장)가 끄고 다시 켜도 구름으로 돌아온다", () => {
      const store = stubStorage();
      store.set(STORAGE_KEY, JSON.stringify({ pack: "cloud", volume: 0.4 }));
      expect(store.has(LAST_PACK_STORAGE_KEY)).toBe(false);
      setSoundSettings(toggleSoundSettings(getSoundSettings(), getLastSoundPack()));
      expect(getSoundSettings()).toEqual({ pack: OFF, volume: 0.4 });
      expect(store.get(LAST_PACK_STORAGE_KEY)).toBe("cloud");
      setSoundSettings(toggleSoundSettings(getSoundSettings(), getLastSoundPack()));
      expect(getSoundSettings()).toEqual({ pack: "cloud", volume: 0.4 });
    });

    it("이미 직전 팩 기억이 있으면 끄고 켜도 그 팩 그대로", () => {
      const store = stubStorage();
      setSoundSettings({ pack: "wood", volume: 0.5 });
      setSoundSettings(toggleSoundSettings(getSoundSettings(), getLastSoundPack()));
      expect(store.get(LAST_PACK_STORAGE_KEY)).toBe("wood");
      setSoundSettings(toggleSoundSettings(getSoundSettings(), getLastSoundPack()));
      expect(getSoundSettings()).toEqual({ pack: "wood", volume: 0.5 });
    });

    it("이미 꺼진 상태에서 또 꺼도(off → off) 직전 팩 기억은 그대로", () => {
      const store = stubStorage();
      store.set(STORAGE_KEY, JSON.stringify({ pack: OFF, volume: 0.5 }));
      store.set(LAST_PACK_STORAGE_KEY, "pebble");
      setSoundSettings({ pack: OFF, volume: 0.5 });
      expect(store.get(LAST_PACK_STORAGE_KEY)).toBe("pebble");
      expect(getLastSoundPack()).toBe("pebble");
    });

    it("꺼진 채 저장된 옛 사용자가 또 꺼도 기억을 새로 만들지 않는다(켜면 레트로)", () => {
      const store = stubStorage();
      store.set(STORAGE_KEY, JSON.stringify({ pack: OFF, volume: 0.5 }));
      setSoundSettings({ pack: OFF, volume: 0.5 });
      expect(store.has(LAST_PACK_STORAGE_KEY)).toBe(false);
      expect(getLastSoundPack()).toBe("retro");
    });

    it("저장소가 깨진 값이면 레트로", () => {
      const store = stubStorage();
      store.set(LAST_PACK_STORAGE_KEY, "laser");
      expect(getLastSoundPack()).toBe("retro");
    });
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
