import { describe, expect, it } from "vitest";
import {
  BLINK_CLOSE_MS,
  BLINK_MAX_MS,
  BLINK_MIN_MS,
  CHARACTER_EYES,
  PUPIL_RANGE,
  approach,
  blinkAmount,
  blinkDuration,
  clampPupil,
  idleGaze,
  isDoubleBlink,
  lookOffset,
  nextBlinkDelay,
} from "./motion";

describe("CHARACTER_EYES", () => {
  it("세 캐릭터 모두 눈 두 개가 이미지 안에 있다", () => {
    for (const eyes of Object.values(CHARACTER_EYES)) {
      for (const e of [eyes.left, eyes.right]) {
        expect(e.cx - e.r).toBeGreaterThan(0);
        expect(e.cx + e.r).toBeLessThan(100);
        expect(e.cy - e.r).toBeGreaterThan(0);
        expect(e.cy + e.r).toBeLessThan(100);
      }
      expect(eyes.left.cx).toBeLessThan(eyes.right.cx);
    }
  });
});

describe("lookOffset", () => {
  const face = { x: 100, y: 100 };
  it("커서가 오른쪽이면 오른쪽을 본다", () => {
    expect(lookOffset({ x: 900, y: 100 }, face).x).toBeGreaterThan(0);
  });
  it("커서가 위면 위를 본다", () => {
    expect(lookOffset({ x: 100, y: 0 }, face).y).toBeLessThan(0);
  });
  it("멀리 있어도 허용 범위를 넘지 않는다", () => {
    const v = lookOffset({ x: 99999, y: -99999 }, face);
    expect(Math.hypot(v.x, v.y)).toBeLessThanOrEqual(7.55 * PUPIL_RANGE + 1e-9);
  });
  it("커서와 얼굴이 같으면 가운데", () => {
    expect(lookOffset(face, face)).toEqual({ x: 0, y: 0 });
  });
  it("가까우면 덜 움직인다", () => {
    const near = lookOffset({ x: 140, y: 100 }, face);
    const far = lookOffset({ x: 900, y: 100 }, face);
    expect(near.x).toBeLessThan(far.x);
  });
});

describe("clampPupil", () => {
  it("원 안이면 그대로", () => {
    expect(clampPupil({ x: 1, y: 1 })).toEqual({ x: 1, y: 1 });
  });
  it("원 밖이면 원 위로", () => {
    const v = clampPupil({ x: 30, y: 40 }, 5);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(5);
    expect(v.x / v.y).toBeCloseTo(30 / 40);
  });
});

describe("approach", () => {
  it("시간이 지나면 목표에 가까워지고 지나치지 않는다", () => {
    const a = approach(0, 10, 16);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(10);
    expect(approach(0, 10, 100000)).toBeCloseTo(10);
  });
  it("dt 0 이면 그대로", () => {
    expect(approach(3, 10, 0)).toBe(3);
  });
  it("프레임이 달라도 같은 시간 뒤엔 거의 같다", () => {
    let a = 0;
    for (let i = 0; i < 6; i++) a = approach(a, 10, 16);
    const b = approach(0, 10, 96);
    expect(a).toBeCloseTo(b, 6);
  });
});

describe("깜빡임", () => {
  it("다음 깜빡임은 2.5~6초 사이", () => {
    expect(nextBlinkDelay(0)).toBe(BLINK_MIN_MS);
    expect(nextBlinkDelay(1)).toBe(BLINK_MAX_MS);
    expect(nextBlinkDelay(0.5)).toBe((BLINK_MIN_MS + BLINK_MAX_MS) / 2);
    expect(nextBlinkDelay(7)).toBe(BLINK_MAX_MS);
  });
  it("가끔 두 번 깜빡인다", () => {
    expect(isDoubleBlink(0.1)).toBe(true);
    expect(isDoubleBlink(0.9)).toBe(false);
  });
  it("한 번: 중간(60ms)에 완전히 감고 120ms 뒤 뜬다", () => {
    expect(blinkAmount(0, false)).toBe(0);
    expect(blinkAmount(BLINK_CLOSE_MS / 2, false)).toBeCloseTo(1);
    expect(blinkAmount(BLINK_CLOSE_MS, false)).toBe(0);
    expect(blinkAmount(500, false)).toBe(0);
    expect(blinkAmount(-5, false)).toBe(0);
  });
  it("두 번: 두 번째 감김이 있다", () => {
    const second = BLINK_CLOSE_MS + 60 + BLINK_CLOSE_MS / 2;
    expect(blinkAmount(second, true)).toBeCloseTo(1);
    expect(blinkAmount(BLINK_CLOSE_MS + 30, true)).toBe(0);
    expect(blinkAmount(blinkDuration(true), true)).toBe(0);
    expect(blinkDuration(true)).toBeGreaterThan(blinkDuration(false));
  });
});

describe("idleGaze", () => {
  it("허용 범위 안의 시선", () => {
    for (const [a, b] of [[0, 0], [0.3, 0.7], [1, 1], [2, -1]]) {
      const v = idleGaze(a, b);
      expect(Math.hypot(v.x, v.y)).toBeLessThanOrEqual(7.55 * PUPIL_RANGE + 1e-9);
    }
  });
});
