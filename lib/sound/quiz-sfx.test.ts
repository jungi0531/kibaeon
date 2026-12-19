import { describe, expect, it, vi } from "vitest";
import { masterOutputOf } from "./master-bus";
import { OFF } from "./packs";
import { createQuizSfxPlayer } from "./quiz-sfx";

const makeFakeAudioContext = () => {
  const started: { freq: number; startAt: number; stopAt: number }[] = [];
  const ctx = {
    state: "running" as AudioContextState,
    currentTime: 10,
    destination: {},
    resume: vi.fn(async () => {}),
    createOscillator: () => {
      const osc = {
        type: "sine" as OscillatorType,
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn().mockReturnThis(),
        start: vi.fn((t = 0) => {
          const call = osc.frequency.setValueAtTime.mock.calls[0];
          started.push({ freq: call ? Number(call[0]) : 0, startAt: t, stopAt: 0 });
        }),
        stop: vi.fn((t = 0) => {
          if (started.length > 0) started[started.length - 1].stopAt = t;
        }),
      };
      return osc;
    },
    createGain: () => ({
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn().mockReturnThis(),
    }),
  };
  return { ctx: ctx as unknown as AudioContext, started };
};

describe("퀴즈 정답 공개 4연음 효과음", () => {
  it("공유 컨텍스트가 잠들어(suspended) 있으면 예약하지 않고 깨우기만 한다(나중에 몰아서 울리지 않게)", () => {
    const fake = makeFakeAudioContext();
    (fake.ctx as unknown as { state: string }).state = "suspended";
    const play = createQuizSfxPlayer({
      getContext: () => fake.ctx,
      getSettings: () => ({ pack: "retro", volume: 0.4 }),
    });
    play("solved");
    expect(fake.started).toHaveLength(0);
    expect(fake.ctx.resume).toHaveBeenCalled();
  });

  it("컨텍스트가 없으면 조용히 넘어간다", () => {
    const play = createQuizSfxPlayer({
      getContext: () => null,
      getSettings: () => ({ pack: "retro", volume: 0.4 }),
    });
    expect(() => play("timeout")).not.toThrow();
  });

  it("소리 끄기(OFF) 또는 볼륨 0이면 소리를 내지 않는다", () => {
    const fake = makeFakeAudioContext();
    const play = createQuizSfxPlayer({
      getContext: () => fake.ctx,
      getSettings: () => ({ pack: OFF, volume: 0.5 }),
    });
    play("solved");
    expect(fake.started).toHaveLength(0);
  });

  it("정답 시 4개의 상승 음정을 순차 재생한다", () => {
    const fake = makeFakeAudioContext();
    const play = createQuizSfxPlayer({
      getContext: () => fake.ctx,
      getSettings: () => ({ pack: "retro", volume: 0.4 }),
    });
    play("solved");
    expect(fake.started).toHaveLength(4);
    expect(fake.started[0].freq).toBeLessThan(fake.started[1].freq);
    expect(fake.started[1].freq).toBeLessThan(fake.started[2].freq);
    expect(fake.started[2].freq).toBeLessThan(fake.started[3].freq);
    expect(fake.started[1].startAt).toBeGreaterThan(fake.started[0].startAt);
  });

  it("시간 초과 시에도 차분한 톤으로 4음을 순차 재생한다", () => {
    const fake = makeFakeAudioContext();
    const play = createQuizSfxPlayer({
      getContext: () => fake.ctx,
      getSettings: () => ({ pack: "retro", volume: 0.4 }),
    });
    play("timeout");
    expect(fake.started).toHaveLength(4);
    expect(fake.started[3].freq).toBeLessThan(550);
  });

  it("출력은 ctx.destination 이 아니라 마스터 버스로 가고, 음이 끝나면 노드를 끊는다", () => {
    const destination = { kind: "destination" };
    const made: { kind: string; to: unknown[]; disconnect: ReturnType<typeof vi.fn>; onended?: (() => void) | null }[] = [];
    const node = (kind: string) => {
      const n = {
        kind,
        to: [] as unknown[],
        disconnect: vi.fn(),
        onended: null as (() => void) | null,
        connect: (target: unknown) => {
          n.to.push(target);
          return target;
        },
      };
      made.push(n);
      return n;
    };
    const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
    const ctx = {
      state: "running",
      currentTime: 1,
      destination,
      createOscillator: () => ({ ...node("osc"), type: "sine", frequency: param(), start: vi.fn(), stop: vi.fn() }),
      createGain: () => Object.assign(node("gain"), { gain: param() }),
    } as unknown as AudioContext;
    const bus: unknown = masterOutputOf(ctx);
    const oscs: { onended?: (() => void) | null; disconnect: ReturnType<typeof vi.fn> }[] = [];
    const realCreate = (ctx as unknown as { createOscillator: () => unknown }).createOscillator;
    (ctx as unknown as { createOscillator: () => unknown }).createOscillator = () => {
      const o = realCreate() as { onended?: (() => void) | null; disconnect: ReturnType<typeof vi.fn> };
      oscs.push(o);
      return o;
    };
    createQuizSfxPlayer({ getContext: () => ctx, getSettings: () => ({ pack: "retro", volume: 0.4 }) })("solved");
    const others = made.filter((n) => n !== bus);
    expect(others.some((n) => n.to.includes(bus))).toBe(true);
    expect(others.some((n) => n.to.includes(destination))).toBe(false);
    expect(oscs).toHaveLength(4);
    for (const o of oscs) o.onended?.();
    for (const o of oscs) expect(o.disconnect).toHaveBeenCalled();
  });
});
