import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MULTI_SAMPLE_PACK_URLS, RETRO_SAMPLE_URL, SOUND_PACKS, getSoundPack, getSynthAudioManager } from "./packs";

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

describe("사운드팩 등록", () => {
  it("기존 6종 id·라벨·순서를 그대로 유지한다", () => {
    expect(SOUND_PACKS.map((p) => [p.id, p.label])).toEqual([
      ["retro", "레트로"],
      ["cloud", "구름"],
      ["wood", "나무"],
      ["water", "물방울"],
      ["pebble", "조약돌"],
      ["pencil", "연필"],
    ]);
  });

  it("합성 5종은 실제 CC0 샘플 4개(01~04.wav)로 재생한다", () => {
    for (const id of ["cloud", "wood", "water", "pebble", "pencil"] as const) {
      const urls = MULTI_SAMPLE_PACK_URLS[id];
      expect(urls).toEqual([1, 2, 3, 4].map((n) => `/sounds/${id}/0${n}.wav`));
      for (const url of urls) expect(existsSync(join(process.cwd(), "public", url))).toBe(true);
    }
  });

  it("레트로 샘플 파일도 그대로 있다", () => {
    expect(existsSync(join(process.cwd(), "public", RETRO_SAMPLE_URL))).toBe(true);
  });
});
