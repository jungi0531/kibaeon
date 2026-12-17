import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createThrottle } from "./throttle";

describe("createThrottle (최대 10회/초)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("첫 값은 바로, 간격 안의 값은 마지막 것만 간격 끝에", () => {
    const sent: number[] = [];
    const t = createThrottle((v: number) => sent.push(v), 100);
    t.push(1);
    t.push(2);
    t.push(3);
    expect(sent).toEqual([1]);
    vi.advanceTimersByTime(99);
    expect(sent).toEqual([1]);
    vi.advanceTimersByTime(1);
    expect(sent).toEqual([1, 3]);
  });

  it("1초 동안 계속 입력해도 최대 10~11회", () => {
    const sent: number[] = [];
    const t = createThrottle((v: number) => sent.push(v), 100);
    for (let i = 0; i < 100; i++) {
      t.push(i);
      vi.advanceTimersByTime(10);
    }
    vi.advanceTimersByTime(200);
    expect(sent.length).toBeLessThanOrEqual(11);
    expect(sent.at(-1)).toBe(99); // 마지막 값은 반드시 전송
  });

  it("flush 는 대기 값을 즉시 보내고, cancel 은 버린다", () => {
    const sent: number[] = [];
    const t = createThrottle((v: number) => sent.push(v), 100);
    t.push(1);
    t.push(2);
    t.flush();
    expect(sent).toEqual([1, 2]);
    t.push(3);
    t.cancel();
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([1, 2]);
  });
});

describe("보강: createThrottle 엣지", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("간격이 지난 뒤의 값은 바로 보낸다", () => {
    const sent: number[] = [];
    const t = createThrottle((v: number) => sent.push(v), 100);
    t.push(1);
    vi.advanceTimersByTime(500);
    t.push(2);
    expect(sent).toEqual([1, 2]);
  });

  it("보낼 값이 없을 때 flush 는 아무것도 보내지 않는다", () => {
    const sent: number[] = [];
    const t = createThrottle((v: number) => sent.push(v), 100);
    t.flush();
    expect(sent).toEqual([]);
  });

  it("cancel 뒤에도 다시 쓸 수 있다", () => {
    const sent: number[] = [];
    const t = createThrottle((v: number) => sent.push(v), 100);
    t.push(1);
    t.push(2);
    t.cancel();
    vi.advanceTimersByTime(100);
    t.push(3);
    expect(sent).toEqual([1, 3]);
  });

  it("주입한 시계를 쓴다", () => {
    let time = 1000;
    const timers: (() => void)[] = [];
    const sent: number[] = [];
    const t = createThrottle((v: number) => sent.push(v), 100, {
      now: () => time,
      setTimeout: (fn) => timers.push(fn),
      clearTimeout: () => {},
    });
    t.push(1);
    t.push(2);
    expect(sent).toEqual([1]);
    time = 1100;
    timers[0]();
    expect(sent).toEqual([1, 2]);
  });
});
