import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { BATTERY_MAPS, DEFAULT_BATTERY_MAP, batteryMapOf, isBatteryMapId, pickRandomBatteryMap } from "./maps";

const css = readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");

describe("아레나 맵", () => {
  it("6종(충전 책상·모눈 노트·레트로 작업대·레트로 전자 공방·햇살 피크닉·다락방 보드)이고 이미지가 public 에 있다", () => {
    expect(BATTERY_MAPS.map((m) => m.id)).toEqual(["desk", "grid", "cafe", "workshop", "picnic", "board"]);
    expect(BATTERY_MAPS.map((m) => m.label)).toEqual(["충전 책상", "모눈 노트", "레트로 작업대", "레트로 전자 공방", "햇살 피크닉", "다락방 보드"]);
    for (const m of BATTERY_MAPS) {
      expect(m.imageSrc).toBe(`/images/battery/map-${m.id}.webp`);
      // 하드코딩 hex 대신 테마 토큰(app/globals.css 의 --color-map-*)
      expect(m.fallbackBg).toBe(`var(--color-map-${m.id})`);
      expect(css).toMatch(new RegExp(`--color-map-${m.id}:\\s*#[0-9a-fA-F]{6};`));
      expect(existsSync(path.join(process.cwd(), "public", m.imageSrc))).toBe(true);
    }
    expect(DEFAULT_BATTERY_MAP).toBe("desk");
  });

  it("batteryMapOf: 모르는 값이면 기본 맵(desk)", () => {
    expect(batteryMapOf("picnic").id).toBe("picnic");
    expect(batteryMapOf(undefined).id).toBe("desk");
    expect(batteryMapOf("nope").id).toBe("desk");
    expect(isBatteryMapId("board")).toBe(true);
    expect(isBatteryMapId("x")).toBe(false);
    expect(isBatteryMapId(3)).toBe(false);
  });

  it("pickRandomBatteryMap: 난수에 따라 6종 중 하나", () => {
    expect(pickRandomBatteryMap(undefined, () => 0)).toBe("desk");
    expect(pickRandomBatteryMap(undefined, () => 0.5)).toBe("workshop");
    expect(pickRandomBatteryMap(undefined, () => 0.999)).toBe("board");
    expect(pickRandomBatteryMap(undefined, () => 1)).toBe("board");
  });

  it("pickRandomBatteryMap: 직전 맵은 빼고 나머지 5종 중에서 고른다", () => {
    for (const prev of BATTERY_MAPS.map((m) => m.id)) {
      const seen = new Set<string>();
      for (let i = 0; i < 50; i++) {
        const next = pickRandomBatteryMap(prev, () => i / 50);
        expect(next).not.toBe(prev);
        expect(isBatteryMapId(next)).toBe(true);
        seen.add(next);
      }
      expect(seen.size).toBe(5);
    }
    // 직전 맵이 board 면 남은 목록 [desk, grid, cafe, workshop, picnic]
    expect(pickRandomBatteryMap("board", () => 0.999)).toBe("picnic");
  });
});
