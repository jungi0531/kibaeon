import { describe, expect, it } from "vitest";
import { previewSoundPack } from "./index";
import { canPreviewPack, canPreviewSound, shouldPreviewOnChoose, soundPackOptions, soundPackStatus, soundStatusText, withSoundPack } from "./pack-options";
import { OFF, SOUND_PACKS, getSoundPack } from "./packs";
import { DEFAULT_SOUND_SETTINGS, parseSoundSettings } from "./settings";

describe("사운드팩 목록(6종)", () => {
  it("레트로가 첫 번째(기본값)이고 구름·나무·물방울·조약돌·연필이 뒤따른다", () => {
    expect(SOUND_PACKS.map((p) => p.id)).toEqual(["retro", "cloud", "wood", "water", "pebble", "pencil"]);
    expect(SOUND_PACKS.map((p) => p.label)).toEqual(["레트로", "구름", "나무", "물방울", "조약돌", "연필"]);
    expect(DEFAULT_SOUND_SETTINGS.pack).toBe("retro");
  });

  it("새 팩도 저장값에서 복원된다", () => {
    for (const id of ["cloud", "wood", "water", "pebble", "pencil"]) {
      expect(parseSoundSettings(JSON.stringify({ pack: id, volume: 0.5 })).pack).toBe(id);
    }
  });

  it("모든 팩이 context·unlock·prepare 를 제공한다(카운트다운·퀴즈 효과음이 함께 씀)", () => {
    for (const p of SOUND_PACKS) {
      expect(typeof p.context).toBe("function");
      expect(typeof p.unlock).toBe("function");
      expect(typeof p.prepare).toBe("function");
    }
  });

  it("SSR(window 없음)에서 어느 팩을 재생해도 오류 없음", () => {
    for (const p of SOUND_PACKS) {
      expect(() => getSoundPack(p.id)?.play(0.5)).not.toThrow();
      expect(() => p.unlock?.()).not.toThrow();
    }
  });
});

describe("설정 창 팩 고르기(순수)", () => {
  it("현재 팩만 선택된 목록을 돌려준다", () => {
    const options = soundPackOptions({ pack: "wood", volume: 0.3 });
    expect(options.map((o) => o.id)).toEqual(["retro", "cloud", "wood", "water", "pebble", "pencil"]);
    expect(options.filter((o) => o.selected).map((o) => o.id)).toEqual(["wood"]);
  });

  it("꺼져 있으면 아무 팩도 선택되지 않는다", () => {
    expect(soundPackOptions({ pack: OFF, volume: 0.3 }).some((o) => o.selected)).toBe(false);
  });

  it("팩을 고르면 음량은 그대로 두고 팩만 바꾼다(꺼져 있었으면 켠다)", () => {
    expect(withSoundPack({ pack: "retro", volume: 0.7 }, "water")).toEqual({ pack: "water", volume: 0.7 });
    expect(withSoundPack({ pack: OFF, volume: 0.2 }, "cloud")).toEqual({ pack: "cloud", volume: 0.2 });
  });

  it("모르는 팩 id 나 off 는 무시한다", () => {
    const base = { pack: "retro", volume: 0.3 };
    expect(withSoundPack(base, "laser")).toBe(base);
    expect(withSoundPack(base, OFF)).toBe(base);
  });

  it("미리듣기는 소리가 켜져 있을 때만", () => {
    expect(canPreviewPack({ pack: "pebble", volume: 0.3 })).toBe(true);
    expect(canPreviewPack({ pack: OFF, volume: 0.3 })).toBe(false);
    expect(canPreviewPack({ pack: "laser", volume: 0.3 })).toBe(false);
  });
});

describe("previewSoundPack (고른 팩 소리 한 번)", () => {
  it("SSR 이나 off·모르는 팩이면 조용히 넘어간다", () => {
    for (const id of ["retro", "pencil", OFF, "laser"]) expect(() => previewSoundPack(id)).not.toThrow();
  });
});

describe("내 정보 타건음: 미리듣기·상태 안내", () => {
  it("canPreviewSound: 소리가 켜져 있고 음량이 0 보다 클 때만", () => {
    expect(canPreviewSound({ pack: "wood", volume: 0.3 })).toBe(true);
    expect(canPreviewSound({ pack: OFF, volume: 0.3 })).toBe(false);
    expect(canPreviewSound({ pack: "wood", volume: 0 })).toBe(false);
    expect(canPreviewSound({ pack: "laser", volume: 0.3 })).toBe(false);
  });

  it("soundPackStatus: 꺼짐 → off, 음량 0 → muted, 그 밖 → ready(꺼짐이 우선)", () => {
    expect(soundPackStatus({ pack: OFF, volume: 0.3 })).toBe("off");
    expect(soundPackStatus({ pack: OFF, volume: 0 })).toBe("off");
    expect(soundPackStatus({ pack: "pebble", volume: 0 })).toBe("muted");
    expect(soundPackStatus({ pack: "pebble", volume: 0.01 })).toBe("ready");
  });

  it("soundStatusText: 꺼짐·0% 일 때만 짧은 안내(해요체, 이모지 없음)", () => {
    expect(soundStatusText("off")).toBe("소리가 꺼져 있어요. 타건음을 고르면 바로 켜져요.");
    expect(soundStatusText("muted")).toBe("설정에서 음량을 올리면 미리들을 수 있어요.");
    expect(soundStatusText("ready")).toBeNull();
    for (const s of ["off", "muted"] as const) expect(soundStatusText(s)).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("shouldPreviewOnChoose: 꺼져 있었더라도 고르면 켜지므로, 음량이 0 보다 크면 들려준다", () => {
    expect(shouldPreviewOnChoose({ pack: OFF, volume: 0.3 })).toBe(true);
    expect(shouldPreviewOnChoose({ pack: "retro", volume: 0.3 })).toBe(true);
    expect(shouldPreviewOnChoose({ pack: OFF, volume: 0 })).toBe(false);
  });
});
