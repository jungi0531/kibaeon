import { describe, expect, it, vi } from "vitest";
import { createVoicePool } from "./voice-pool";

const voice = () => ({ stop: vi.fn() });

describe("동시 보이스 제한", () => {
  it("한도까지는 그대로 둔다", () => {
    const pool = createVoicePool(3);
    const vs = [voice(), voice(), voice()];
    vs.forEach((v) => pool.add(v));
    expect(pool.size()).toBe(3);
    for (const v of vs) expect(v.stop).not.toHaveBeenCalled();
  });

  it("넘치면 가장 오래된 보이스부터 멈추고 뺀다", () => {
    const pool = createVoicePool(2);
    const [a, b, c, d] = [voice(), voice(), voice(), voice()];
    [a, b, c, d].forEach((v) => pool.add(v));
    expect(a.stop).toHaveBeenCalledTimes(1);
    expect(b.stop).toHaveBeenCalledTimes(1);
    expect(c.stop).not.toHaveBeenCalled();
    expect(pool.size()).toBe(2);
  });

  it("끝난 보이스는 remove 로 빠지고, 없는 보이스를 빼도 괜찮다", () => {
    const pool = createVoicePool(2);
    const [a, b] = [voice(), voice()];
    pool.add(a);
    pool.add(b);
    pool.remove(a);
    pool.remove(a);
    expect(pool.size()).toBe(1);
    pool.add(voice());
    expect(b.stop).not.toHaveBeenCalled();
  });

  it("멈추다 예외가 나도 다른 보이스 정리는 계속한다", () => {
    const pool = createVoicePool(1);
    const bad = {
      stop: vi.fn(() => {
        throw new Error("already stopped");
      }),
    };
    pool.add(bad);
    expect(() => pool.add(voice())).not.toThrow();
    expect(pool.size()).toBe(1);
  });
});
