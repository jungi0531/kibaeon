import { describe, expect, it, vi } from "vitest";
import { MASTER_BUS, masterOutputOf, masterBusPeak } from "./master-bus";

interface FakeNode {
  kind: string;
  connect: ReturnType<typeof vi.fn>;
}

const param = () => ({ value: 0, setValueAtTime: vi.fn() });

const node = (kind: string, extra: Record<string, unknown> = {}): FakeNode & Record<string, unknown> => ({
  kind,
  connect: vi.fn((n: unknown) => n),
  ...extra,
});

const makeCtx = ({ gain = true, compressor = true } = {}) => {
  const destination = { kind: "destination" };
  const gains: ReturnType<typeof node>[] = [];
  const compressors: ReturnType<typeof node>[] = [];
  const ctx: Record<string, unknown> = { destination, currentTime: 0 };
  if (gain)
    ctx.createGain = vi.fn(() => {
      const g = node("gain", { gain: param() });
      gains.push(g);
      return g;
    });
  if (compressor)
    ctx.createDynamicsCompressor = vi.fn(() => {
      const c = node("compressor", {
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
      });
      compressors.push(c);
      return c;
    });
  return { ctx, audio: ctx as unknown as AudioContext, destination, gains, compressors };
};

describe("마스터 버스(헤드룸 + 리미터)", () => {
  it("헤드룸 게인 → 리미터(컴프레서) → destination 으로 잇고, 헤드룸 게인을 입구로 돌려준다", () => {
    const fake = makeCtx();
    const bus = masterOutputOf(fake.audio);
    expect(fake.gains).toHaveLength(1);
    expect(fake.compressors).toHaveLength(1);
    expect(bus).toBe(fake.gains[0]);
    expect(fake.gains[0].connect).toHaveBeenCalledWith(fake.compressors[0]);
    expect(fake.compressors[0].connect).toHaveBeenCalledWith(fake.destination);
  });

  it("컨텍스트마다 한 번만 만든다(WeakMap 캐시)", () => {
    const fake = makeCtx();
    const a = masterOutputOf(fake.audio);
    const b = masterOutputOf(fake.audio);
    expect(a).toBe(b);
    expect(fake.gains).toHaveLength(1);
    const other = makeCtx();
    expect(masterOutputOf(other.audio)).not.toBe(a);
  });

  it("리미터 설정: 빠른 어택, 높은 비율, 0dBFS 아래 문턱", () => {
    const fake = makeCtx();
    masterOutputOf(fake.audio);
    const c = fake.compressors[0] as unknown as Record<string, { value: number }>;
    expect(c.threshold.value).toBe(MASTER_BUS.thresholdDb);
    expect(c.ratio.value).toBe(MASTER_BUS.ratio);
    expect(c.attack.value).toBe(MASTER_BUS.attackSec);
    expect(c.release.value).toBe(MASTER_BUS.releaseSec);
    expect(c.knee.value).toBe(MASTER_BUS.kneeDb);
    expect(MASTER_BUS.thresholdDb).toBeLessThan(0);
    expect(MASTER_BUS.ratio).toBeGreaterThanOrEqual(12);
    expect(MASTER_BUS.attackSec).toBeLessThanOrEqual(0.005);
    const g = fake.gains[0] as unknown as { gain: { value: number } };
    expect(g.gain.value).toBe(MASTER_BUS.headroom);
    expect(MASTER_BUS.headroom).toBeGreaterThan(0);
    expect(MASTER_BUS.headroom).toBeLessThan(1);
  });

  it("컴프레서가 없으면 헤드룸 게인 → destination", () => {
    const fake = makeCtx({ compressor: false });
    const bus = masterOutputOf(fake.audio);
    expect(bus).toBe(fake.gains[0]);
    expect(fake.gains[0].connect).toHaveBeenCalledWith(fake.destination);
  });

  it("게인도 없으면 destination 그대로", () => {
    const fake = makeCtx({ gain: false, compressor: false });
    expect(masterOutputOf(fake.audio)).toBe(fake.destination);
  });

  it("노드를 만들다 예외가 나면 destination 으로 폴백한다", () => {
    const fake = makeCtx();
    fake.ctx.createDynamicsCompressor = () => {
      throw new Error("unsupported");
    };
    const bus = masterOutputOf(fake.audio);
    expect(bus).toBe(fake.gains[0]);
    expect(fake.gains[0].connect).toHaveBeenCalledWith(fake.destination);
  });

  it("스펙 값: 헤드룸 0.8, 문턱 -3dB, 니 6dB, 비율 16, 어택 2ms, 릴리스 60ms", () => {
    expect(MASTER_BUS).toEqual({ headroom: 0.8, thresholdDb: -3, kneeDb: 6, ratio: 16, attackSec: 0.002, releaseSec: 0.06 });
  });

  it("헤드룸: 입력 합이 1 이어도 리미터 앞에서 0dBFS 아래로 내린다", () => {
    expect(masterBusPeak(1)).toBeLessThan(1);
    expect(masterBusPeak(0.5)).toBeCloseTo(0.5 * MASTER_BUS.headroom);
    expect(masterBusPeak(-1)).toBe(0);
    expect(masterBusPeak(Number.NaN)).toBe(0);
  });
});
