import { describe, expect, it, vi } from "vitest";
import { OFF } from "./packs";
import { WALL_SFX_LEVEL, comboPitchRatio, createWallSfxPlayer, wallPeakLevel, wallSoundPlan } from "./wall-sfx";

const param = () => ({ setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });

const makeFakeAudioContext = () => {
  const sources: { kind: string; start: ReturnType<typeof vi.fn> }[] = [];
  const node = () => ({ connect: vi.fn((n: unknown) => n), disconnect: vi.fn() });
  const ctx = {
    state: "running" as string,
    currentTime: 3,
    sampleRate: 8000,
    destination: {},
    resume: vi.fn(async () => {}),
    createOscillator: () => {
      const o = { ...node(), type: "sine", frequency: param(), start: vi.fn(), stop: vi.fn(), onended: null };
      sources.push({ kind: "osc", start: o.start });
      return o;
    },
    createBufferSource: () => {
      const s = { ...node(), buffer: null, start: vi.fn(), stop: vi.fn(), onended: null };
      sources.push({ kind: "noise", start: s.start });
      return s;
    },
    createBuffer: (_c: number, length: number) => {
      const data = new Float32Array(length);
      return { length, getChannelData: () => data };
    },
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), type: "lowpass", frequency: param(), Q: param() }),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    }),
  };
  return { ctx: ctx as unknown as AudioContext, raw: ctx, sources };
};

describe("벽 뚫기 효과음 설계(순수)", () => {
  it("콤보가 오를수록 통과음 음정이 오르고, 상한이 있다", () => {
    expect(comboPitchRatio(0)).toBe(1);
    expect(comboPitchRatio(4)).toBeGreaterThan(comboPitchRatio(1));
    expect(comboPitchRatio(100)).toBe(comboPitchRatio(12));
  });
  it("통과: 종이 찢어짐(노이즈) + 도장(톤)", () => {
    const plan = wallSoundPlan("pass", 0);
    expect(plan.some((v) => v.type === "noise")).toBe(true);
    expect(plan.some((v) => v.type === "tone")).toBe(true);
    const high = wallSoundPlan("pass", 8).find((v) => v.type === "tone");
    const low = wallSoundPlan("pass", 0).find((v) => v.type === "tone");
    expect(high && low && high.type === "tone" && low.type === "tone" && high.startHz > low.startHz).toBe(true);
  });
  it("충돌: 나무 저음 툭(200Hz 아래로 떨어짐)", () => {
    const tone = wallSoundPlan("crash", 0).find((v) => v.type === "tone");
    expect(tone?.type === "tone" && tone.endHz < 200).toBe(true);
  });
  it("임박 똑딱: 짧고 절제된 저음 하나", () => {
    const plan = wallSoundPlan("tick", 0);
    expect(plan).toHaveLength(1);
    expect(plan[0].type === "tone" && plan[0].startHz < 600 && plan[0].decaySec <= 0.08).toBe(true);
  });
  it("보스 돌파: 도장 + 세 음 화음", () => {
    const tones = wallSoundPlan("boss", 0).filter((v) => v.type === "tone");
    expect(tones.length).toBeGreaterThanOrEqual(4);
  });
  it("최대 볼륨에서도 합친 최고 레벨이 1 을 넘지 않는다", () => {
    for (const kind of ["pass", "crash", "tick", "boss"] as const) {
      expect(wallPeakLevel(kind, 1)).toBeLessThan(1);
      expect(wallPeakLevel(kind, 5)).toBe(wallPeakLevel(kind, 1));
    }
    expect(WALL_SFX_LEVEL).toBeGreaterThan(0);
  });
});

describe("벽 뚫기 효과음 재생", () => {
  it("소리 끄기·볼륨 0 이면 내지 않는다", () => {
    const fake = makeFakeAudioContext();
    createWallSfxPlayer({ getContext: () => fake.ctx, getSettings: () => ({ pack: OFF, volume: 0.5 }) })("pass");
    createWallSfxPlayer({ getContext: () => fake.ctx, getSettings: () => ({ pack: "retro", volume: 0 }) })("pass");
    expect(fake.sources).toHaveLength(0);
  });
  it("잠든 컨텍스트에는 예약하지 않고 깨우기만 한다", () => {
    const fake = makeFakeAudioContext();
    fake.raw.state = "suspended";
    createWallSfxPlayer({ getContext: () => fake.ctx, getSettings: () => ({ pack: "retro", volume: 0.4 }) })("crash");
    expect(fake.sources).toHaveLength(0);
    expect(fake.raw.resume).toHaveBeenCalled();
  });
  it("깨어 있으면 계획한 음원 수만큼 예약한다", () => {
    const fake = makeFakeAudioContext();
    const play = createWallSfxPlayer({ getContext: () => fake.ctx, getSettings: () => ({ pack: "retro", volume: 0.4 }) });
    play("boss");
    expect(fake.sources).toHaveLength(wallSoundPlan("boss", 0).length);
    expect(fake.sources.every((s) => s.start.mock.calls.length === 1)).toBe(true);
  });
  it("컨텍스트가 없거나 노드 생성이 실패해도 던지지 않는다", () => {
    expect(() => createWallSfxPlayer({ getContext: () => null, getSettings: () => ({ pack: "retro", volume: 0.4 }) })("tick")).not.toThrow();
    const fake = makeFakeAudioContext();
    fake.raw.createOscillator = () => {
      throw new Error("nope");
    };
    expect(() => createWallSfxPlayer({ getContext: () => fake.ctx, getSettings: () => ({ pack: "retro", volume: 0.4 }) })("pass", 3)).not.toThrow();
  });
});
