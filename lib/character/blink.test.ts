import { describe, expect, it } from "vitest";
import { BLINK_CLOSED_MS, BLINK_GAP_MS, BLINK_MAX_MS, BLINK_MIN_MS, DOUBLE_BLINK_CHANCE, blinkTimeline, nextBlink } from "./blink";

const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("nextBlink: 다음 깜빡임 예약", () => {
  it("간격은 2~6초", () => {
    expect(BLINK_MIN_MS).toBe(2000);
    expect(BLINK_MAX_MS).toBe(6000);
    expect(nextBlink(seq(0, 0.9)).delayMs).toBe(2000);
    expect(nextBlink(seq(0.5, 0.9)).delayMs).toBe(4000);
    expect(nextBlink(seq(1, 0.9)).delayMs).toBe(6000);
  });

  it("가끔 두 번 깜빡인다", () => {
    expect(nextBlink(seq(0.5, 0)).count).toBe(2);
    expect(nextBlink(seq(0.5, DOUBLE_BLINK_CHANCE - 0.01)).count).toBe(2);
    expect(nextBlink(seq(0.5, DOUBLE_BLINK_CHANCE)).count).toBe(1);
    expect(nextBlink(seq(0.5, 0.99)).count).toBe(1);
  });

  it("난수가 범위를 벗어나거나 NaN 이어도 간격은 범위 안", () => {
    expect(nextBlink(seq(-3, 0.9)).delayMs).toBe(2000);
    expect(nextBlink(seq(7, 0.9)).delayMs).toBe(6000);
    expect(nextBlink(seq(Number.NaN, Number.NaN))).toEqual({ delayMs: 2000, count: 1 });
  });

  it("정수 밀리초", () => {
    expect(Number.isInteger(nextBlink(seq(0.123456, 0.9)).delayMs)).toBe(true);
  });

  it("난수를 정확히 두 번 쓴다", () => {
    let calls = 0;
    nextBlink(() => {
      calls++;
      return 0.5;
    });
    expect(calls).toBe(2);
  });
});

describe("blinkTimeline: 감았다 뜨는 순서", () => {
  it("한 번: 감고 → 뜬다", () => {
    expect(blinkTimeline(1)).toEqual([
      { atMs: 0, closed: true },
      { atMs: BLINK_CLOSED_MS, closed: false },
    ]);
  });
  it("두 번: 감고-뜨고-감고-뜬다", () => {
    const t = blinkTimeline(2);
    expect(t.map((s) => s.closed)).toEqual([true, false, true, false]);
    expect(t[2].atMs).toBe(BLINK_CLOSED_MS + BLINK_GAP_MS);
    expect(t[3].atMs).toBe(2 * BLINK_CLOSED_MS + BLINK_GAP_MS);
  });
  it("시간은 늘어나기만 하고 마지막은 뜬 눈", () => {
    for (const c of [1, 2] as const) {
      const t = blinkTimeline(c);
      for (let i = 1; i < t.length; i++) expect(t[i].atMs).toBeGreaterThan(t[i - 1].atMs);
      expect(t.at(-1)?.closed).toBe(false);
    }
  });
  it("감은 시간은 만화처럼 짧다(150ms 이하)", () => {
    expect(BLINK_CLOSED_MS).toBeLessThanOrEqual(150);
  });
});
