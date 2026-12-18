import { describe, expect, it, vi } from "vitest";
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
  it("소리 끄기(OFF) 또는 볼륨 0이면 소리를 내지 않는다", () => {
    const fake = makeFakeAudioContext();
    const play = createQuizSfxPlayer({
      createContext: () => fake.ctx,
      getSettings: () => ({ pack: OFF, volume: 0.5 }),
    });
    play("solved");
    expect(fake.started).toHaveLength(0);
  });

  it("정답 시 4개의 상승 음정을 순차 재생한다", () => {
    const fake = makeFakeAudioContext();
    const play = createQuizSfxPlayer({
      createContext: () => fake.ctx,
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
      createContext: () => fake.ctx,
      getSettings: () => ({ pack: "retro", volume: 0.4 }),
    });
    play("timeout");
    expect(fake.started).toHaveLength(4);
    expect(fake.started[3].freq).toBeLessThan(550);
  });
});
