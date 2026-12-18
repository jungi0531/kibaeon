import { describe, expect, it } from "vitest";
import { parallaxOffset } from "./parallax";

const rect = { left: 100, top: 200, width: 200, height: 100 };

describe("parallaxOffset (포인터 위치 → 이동량)", () => {
  it("요소 가운데에 있으면 0", () => {
    expect(parallaxOffset({ x: 200, y: 250 }, rect, 10)).toEqual({ x: 0, y: 0 });
  });

  it("가장자리로 갈수록 depth 만큼(반대 방향 아님, 포인터 쪽으로) 움직인다", () => {
    expect(parallaxOffset({ x: 300, y: 300 }, rect, 10)).toEqual({ x: 10, y: 10 });
    expect(parallaxOffset({ x: 100, y: 200 }, rect, 10)).toEqual({ x: -10, y: -10 });
    expect(parallaxOffset({ x: 250, y: 250 }, rect, 8)).toEqual({ x: 4, y: 0 });
  });

  it("음수 depth 는 반대로 움직인다(뒤쪽 레이어)", () => {
    expect(parallaxOffset({ x: 300, y: 250 }, rect, -6)).toEqual({ x: -6, y: 0 });
  });

  it("요소 밖으로 멀리 나가도 depth 를 넘지 않는다", () => {
    expect(parallaxOffset({ x: 5000, y: -5000 }, rect, 12)).toEqual({ x: 12, y: -12 });
  });

  it("크기가 0 이거나 숫자가 아니면 0", () => {
    expect(parallaxOffset({ x: 10, y: 10 }, { left: 0, top: 0, width: 0, height: 0 }, 10)).toEqual({ x: 0, y: 0 });
    expect(parallaxOffset({ x: Number.NaN, y: 10 }, rect, 10)).toEqual({ x: 0, y: 0 });
    expect(parallaxOffset({ x: 300, y: 300 }, rect, Number.POSITIVE_INFINITY)).toEqual({ x: 0, y: 0 });
  });

  it("소수점 둘째 자리까지 반올림한다(스타일 문자열이 흔들리지 않게)", () => {
    expect(parallaxOffset({ x: 233.333, y: 250 }, rect, 10)).toEqual({ x: 3.33, y: 0 });
  });
});
