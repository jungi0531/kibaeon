import { describe, expect, it } from "vitest";
import { WALL_LAYOUT, playAreaStyle, stageHeightFor } from "./viewport";

describe("모바일 플레이 영역(visualViewport)", () => {
  it("키보드가 열려 줄어든 높이와 offsetTop 을 그대로 쓴다", () => {
    expect(playAreaStyle({ height: 420.4, offsetTop: 312.6 })).toEqual({ top: 313, height: 420 });
  });
  it("값이 없거나 이상하면 null(기본 inset-0)", () => {
    expect(playAreaStyle(null)).toBeNull();
    expect(playAreaStyle({ height: 0, offsetTop: 0 })).toBeNull();
    expect(playAreaStyle({ height: Number.NaN, offsetTop: 0 })).toBeNull();
  });
  it("offsetTop 이 음수(바운스)면 0", () => {
    expect(playAreaStyle({ height: 500, offsetTop: -20 })).toEqual({ top: 0, height: 500 });
  });
});

describe("무대 높이", () => {
  it("약 400px 화면: HUD 32 + 입력 48 을 빼고 무대 270~300 안에 넣는다", () => {
    const h = stageHeightFor(400);
    expect(h).toBeGreaterThanOrEqual(270);
    expect(h).toBeLessThanOrEqual(300);
  });
  it("아주 낮아도 최소 높이는 지키고, 높으면 최대에서 멈춘다", () => {
    expect(stageHeightFor(200)).toBe(WALL_LAYOUT.minStage);
    expect(stageHeightFor(2000)).toBe(WALL_LAYOUT.maxStage);
  });
});
