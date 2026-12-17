import { describe, expect, it } from "vitest";
import { createDisplayTicker, practiceClockActive, practiceClockKey } from "./clock";

describe("createDisplayTicker", () => {
  it("첫 step 은 항상 변경으로 본다(최신 시각을 한 번은 반영)", () => {
    const ticker = createDisplayTicker(() => "same");
    expect(ticker.step(0)).toBe(true);
  });

  it("표시 키가 같으면 변경 없음, 달라질 때만 변경", () => {
    const ticker = createDisplayTicker((now) => practiceClockKey(0, now));
    expect(ticker.step(0)).toBe(true); // 0.0초
    expect(ticker.step(16)).toBe(false);
    expect(ticker.step(49)).toBe(false);
    expect(ticker.step(51)).toBe(true); // 0.1초 (반올림 경계)
    expect(ticker.step(149)).toBe(false);
    expect(ticker.step(151)).toBe(true); // 0.2초
  });

  it("프레임(약 16ms)마다 돌리면 0.1초 표시를 하나도 건너뛰지 않는다", () => {
    const ticker = createDisplayTicker((now) => practiceClockKey(1000, now));
    const shown: string[] = [];
    for (let t = 1000; t <= 2000; t += 16) {
      if (ticker.step(t)) shown.push(practiceClockKey(1000, t));
    }
    expect(shown).toEqual(["0.0초", "0.1초", "0.2초", "0.3초", "0.4초", "0.5초", "0.6초", "0.7초", "0.8초", "0.9초", "1.0초"]);
  });

  it("시간이 거꾸로 가도(시계 보정) 키만 비교한다", () => {
    const ticker = createDisplayTicker((now) => practiceClockKey(0, now));
    ticker.step(300);
    expect(ticker.step(200)).toBe(true);
    expect(ticker.step(210)).toBe(false);
  });
});

describe("practiceClockKey", () => {
  it("시작 전이면 언제나 0.0초", () => {
    expect(practiceClockKey(null, 0)).toBe("0.0초");
    expect(practiceClockKey(null, 123_456)).toBe("0.0초");
  });

  it("시작 시각과 같거나 이전이면 0.0초", () => {
    expect(practiceClockKey(1000, 1000)).toBe("0.0초");
    expect(practiceClockKey(1000, 900)).toBe("0.0초");
  });

  it("formatSeconds 와 같은 반올림(toFixed(1))", () => {
    expect(practiceClockKey(1000, 1049)).toBe("0.0초");
    expect(practiceClockKey(1000, 1051)).toBe("0.1초");
    expect(practiceClockKey(1000, 13_449)).toBe("12.4초");
    expect(practiceClockKey(1000, 13_451)).toBe("12.5초");
  });
});

describe("practiceClockActive", () => {
  it("시작 전에는 멈춰 있다", () => {
    expect(practiceClockActive(null, false)).toBe(false);
  });
  it("시작했고 끝나지 않았으면 돈다", () => {
    expect(practiceClockActive(0, false)).toBe(true);
    expect(practiceClockActive(1000, false)).toBe(true);
  });
  it("끝나면 멈춘다", () => {
    expect(practiceClockActive(1000, true)).toBe(false);
  });
});
