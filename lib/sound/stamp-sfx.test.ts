import { describe, expect, it, vi } from "vitest";
import { masterOutputOf } from "./master-bus";
import { OFF } from "./packs";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  STAMP_DELAY_SEC,
  STAMP_SAMPLE_LEVEL,
  STAMP_SAMPLE_URL,
  STAMP_SFX,
  STAMP_WAKE_RETRY_MS,
  createStampSfxPlayer,
  preloadStampSound,
  prepareStampSound,
  stampPeakLevel,
  type StampSfxDeps,
} from "./stamp-sfx";

type Param = {
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
};

const param = (): Param => ({
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
});

interface FakeNode {
  kind: "osc" | "gain" | "filter" | "noise";
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  outputs: unknown[];
}
interface FakeSource extends FakeNode {
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}
interface FakeOsc extends FakeSource {
  type: OscillatorType;
  frequency: Param;
}
interface FakeGain extends FakeNode {
  gain: Param;
}
interface FakeFilter extends FakeNode {
  type: BiquadFilterType;
  frequency: Param;
  Q: Param;
}

const makeFakeAudioContext = () => {
  const oscs: FakeOsc[] = [];
  const gains: FakeGain[] = [];
  const filters: FakeFilter[] = [];
  const noises: (FakeSource & { buffer: unknown })[] = [];
  const destination = { kind: "destination" };
  const node = <K extends FakeNode["kind"]>(kind: K) => {
    const outputs: unknown[] = [];
    return {
      kind,
      outputs,
      connect: vi.fn((n: unknown) => {
        outputs.push(n);
        return n;
      }),
      disconnect: vi.fn(),
    };
  };
  const source = <K extends FakeNode["kind"]>(kind: K) => ({ ...node(kind), start: vi.fn(), stop: vi.fn(), onended: null });
  const createBuffer = vi.fn((_channels: number, length: number) => {
    const data = new Float32Array(length);
    return { length, getChannelData: () => data };
  });
  const ctx = {
    state: "running" as string,
    currentTime: 5,
    sampleRate: 48_000,
    destination,
    resume: vi.fn(async () => {}),
    createOscillator: () => {
      const osc: FakeOsc = { ...source("osc"), type: "sine", frequency: param() };
      oscs.push(osc);
      return osc;
    },
    createGain: () => {
      const g: FakeGain = { ...node("gain"), gain: param() };
      gains.push(g);
      return g;
    },
    createBiquadFilter: () => {
      const f: FakeFilter = { ...node("filter"), type: "lowpass", frequency: param(), Q: param() };
      filters.push(f);
      return f;
    },
    createBuffer,
    createBufferSource: () => {
      const s = { ...source("noise"), buffer: null as unknown };
      noises.push(s);
      return s;
    },
  };
  const audio = ctx as unknown as AudioContext;
  // 공유 마스터 버스(오래 사는 노드)는 미리 만들고 효과음 노드 목록에서 뺀다
  const bus = masterOutputOf(audio);
  gains.length = 0;
  return { ctx, audio, oscs, gains, filters, noises, destination, bus, createBuffer };
};

const depsFor = (audio: AudioContext | null, settings = { pack: "retro", volume: 1 }, extra: Partial<StampSfxDeps> = {}): StampSfxDeps => ({
  getContext: () => audio,
  getSettings: () => settings,
  ...extra,
});

/** 게인 노드가 엔벨로프에서 올라가는 가장 큰 값 */
const peakOf = (g: FakeGain): number =>
  Math.max(
    0,
    ...g.gain.setValueAtTime.mock.calls.map((c) => Number(c[0])),
    ...g.gain.linearRampToValueAtTime.mock.calls.map((c) => Number(c[0])),
    ...g.gain.exponentialRampToValueAtTime.mock.calls.map((c) => Number(c[0])),
  );

describe("출석 도장 효과음(쾅!)", () => {
  it("소리 끄기(OFF)면 아무 노드도 만들지 않는다", () => {
    const fake = makeFakeAudioContext();
    createStampSfxPlayer(depsFor(fake.audio, { pack: OFF, volume: 0.5 }))();
    expect(fake.oscs).toHaveLength(0);
    expect(fake.gains).toHaveLength(0);
    expect(fake.noises).toHaveLength(0);
  });

  it("볼륨이 0 이면 아무 노드도 만들지 않는다", () => {
    const fake = makeFakeAudioContext();
    createStampSfxPlayer(depsFor(fake.audio, { pack: "retro", volume: 0 }))();
    expect(fake.gains).toHaveLength(0);
  });

  it("컨텍스트가 없으면(SSR) 조용히 넘어간다", () => {
    expect(() => createStampSfxPlayer(depsFor(null))()).not.toThrow();
  });

  it("컨텍스트를 가져오다 예외가 나도 조용히 넘어간다", () => {
    const play = createStampSfxPlayer({
      getContext: () => {
        throw new Error("no audio");
      },
      getSettings: () => ({ pack: "retro", volume: 1 }),
    });
    expect(() => play()).not.toThrow();
  });

  it("잠든 컨텍스트면 예약하지 않고 깨우기만 한다", () => {
    const fake = makeFakeAudioContext();
    fake.ctx.state = "suspended";
    const unlock = vi.fn();
    createStampSfxPlayer(depsFor(fake.audio, undefined, { unlock }))();
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(fake.oscs).toHaveLength(0);
  });

  it("키 소리 팩과 같은 AudioContext 를 함께 쓴다(새로 만들지 않는다)", () => {
    const fake = makeFakeAudioContext();
    const getContext = vi.fn(() => fake.audio);
    const play = createStampSfxPlayer({ getContext, getSettings: () => ({ pack: "pencil", volume: 0.6 }) });
    play();
    play();
    expect(getContext).toHaveBeenCalledTimes(2);
    // 모든 노드가 같은 컨텍스트의 마스터 버스로 모인다
    const toBus = [...fake.gains, ...fake.filters].filter((n) => n.outputs.includes(fake.bus));
    expect(toBus.length).toBe(2); // 효과음마다 버스 하나
  });

  it("출력은 ctx.destination 이 아니라 마스터 버스(헤드룸 + 리미터)로 간다", () => {
    const fake = makeFakeAudioContext();
    const bus: unknown = masterOutputOf(fake.audio);
    createStampSfxPlayer(depsFor(fake.audio))();
    const intoBus = [...fake.gains, ...fake.filters].filter((n) => n !== bus && n.outputs.includes(bus));
    expect(intoBus).toHaveLength(1);
    const direct = [...fake.gains, ...fake.filters].filter((n) => n !== bus && n.outputs.includes(fake.destination));
    expect(direct).toHaveLength(0);
  });

  it("노이즈 버퍼는 컨텍스트마다 한 번만 만든다", () => {
    const fake = makeFakeAudioContext();
    const play = createStampSfxPlayer(depsFor(fake.audio));
    play();
    play();
    play();
    expect(fake.createBuffer).toHaveBeenCalledTimes(1);
    expect(fake.noises).toHaveLength(3);
    expect(fake.noises[0].buffer).toBe(fake.noises[2].buffer);
  });

  it("낮은 쿵: 사인이 약 150Hz 에서 약 46Hz 로 내려간다", () => {
    const fake = makeFakeAudioContext();
    createStampSfxPlayer(depsFor(fake.audio))();
    const thump = fake.oscs.find((o) => o.type === "sine");
    expect(thump).toBeDefined();
    expect(Number(thump!.frequency.setValueAtTime.mock.calls[0][0])).toBeCloseTo(STAMP_SFX.thump.startHz);
    const [endHz, endAt] = thump!.frequency.exponentialRampToValueAtTime.mock.calls[0].map(Number);
    expect(endHz).toBeCloseTo(STAMP_SFX.thump.endHz);
    expect(STAMP_SFX.thump.startHz).toBeGreaterThanOrEqual(140);
    expect(STAMP_SFX.thump.endHz).toBeLessThanOrEqual(50);
    const startAt = Number(thump!.start.mock.calls[0][0]);
    expect(endAt - startAt).toBeCloseTo(STAMP_SFX.thump.dropSec);
  });

  it("나무 몸통(~280Hz)과 종이 사각임(로우패스 노이즈)을 섞는다", () => {
    const fake = makeFakeAudioContext();
    createStampSfxPlayer(depsFor(fake.audio))();
    const body = fake.oscs.find((o) => o.type !== "sine");
    expect(Number(body!.frequency.setValueAtTime.mock.calls[0][0])).toBeCloseTo(STAMP_SFX.body.hz);
    expect(fake.noises).toHaveLength(1);
    expect(fake.filters.some((f) => f.type === "lowpass")).toBe(true);
  });

  it("모든 음원에 stop 을 예약하고, 다 끝나면 노드를 정리한다", () => {
    const fake = makeFakeAudioContext();
    createStampSfxPlayer(depsFor(fake.audio))();
    const sources: FakeSource[] = [...fake.oscs, ...fake.noises];
    for (const s of sources) expect(s.stop).toHaveBeenCalled();
    for (const s of sources) s.onended?.();
    for (const n of [...fake.gains, ...fake.filters]) expect(n.disconnect).toHaveBeenCalled();
  });

  it("노드를 만들다 예외가 나도 조용히 넘어가고 만든 노드는 정리한다", () => {
    const fake = makeFakeAudioContext();
    (fake.ctx as { createBufferSource: unknown }).createBufferSource = () => {
      throw new Error("unsupported");
    };
    expect(() => createStampSfxPlayer(depsFor(fake.audio))()).not.toThrow();
    for (const n of [...fake.gains, ...fake.oscs]) expect(n.disconnect).toHaveBeenCalled();
  });

  it("클리핑 없음: 최대 볼륨에서도 합친 최고 레벨이 1 보다 확실히 작다", () => {
    expect(stampPeakLevel(1)).toBeLessThan(1);
    expect(stampPeakLevel(1)).toBeGreaterThan(0.3); // 너무 작아 안 들리지도 않게
    expect(stampPeakLevel(5)).toBe(stampPeakLevel(1)); // 볼륨은 1 로 자른다
    expect(stampPeakLevel(0.5)).toBeCloseTo(stampPeakLevel(1) / 2);
  });

  it("실제로 예약한 게인 값도 마스터 × (부분 최고값 합) < 1", () => {
    const fake = makeFakeAudioContext();
    createStampSfxPlayer(depsFor(fake.audio, { pack: "retro", volume: 1 }))();
    const bus = fake.filters.find((f) => f.outputs.includes(fake.bus));
    const master = fake.gains.find((g) => g.outputs.includes(bus) || g.outputs.includes(fake.bus));
    expect(master).toBeDefined();
    const partGains = fake.gains.filter((g) => g !== master);
    const sum = partGains.reduce((acc, g) => acc + peakOf(g), 0);
    expect(peakOf(master!) * sum).toBeLessThan(1);
    for (const g of fake.gains) expect(peakOf(g)).toBeLessThanOrEqual(1);
  });

  describe("연필 소리 토글과 컨텍스트 고르기", () => {
    const nodesOn = (fake: ReturnType<typeof makeFakeAudioContext>) => fake.oscs.length + fake.noises.length;

    it("전역 레트로 + 연필 켬: 레트로 컨텍스트가 잠들어 있어도 공유(합성) 컨텍스트에 예약한다", () => {
      const retro = makeFakeAudioContext();
      retro.ctx.state = "suspended";
      const shared = makeFakeAudioContext();
      const unlock = vi.fn();
      createStampSfxPlayer(depsFor(retro.audio, { pack: "retro", volume: 0.5 }, { unlock, getSharedContext: () => shared.audio }))({ pencilOn: true });
      expect(nodesOn(shared)).toBeGreaterThan(0);
      expect(nodesOn(retro)).toBe(0);
    });

    it("전역 소리 끔(OFF) + 연필 켬: 저장된 음량으로 공유 컨텍스트에서 낸다", () => {
      const retro = makeFakeAudioContext();
      const shared = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(retro.audio, { pack: OFF, volume: 0.4 }, { getSharedContext: () => shared.audio }))({ pencilOn: true });
      expect(nodesOn(shared)).toBeGreaterThan(0);
      expect(nodesOn(retro)).toBe(0);
    });

    it("전역 소리 끔(OFF) + 연필 끔: 조용하다", () => {
      const retro = makeFakeAudioContext();
      const shared = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(retro.audio, { pack: OFF, volume: 0.4 }, { getSharedContext: () => shared.audio }))({ pencilOn: false });
      expect(nodesOn(shared) + nodesOn(retro)).toBe(0);
    });

    it("음량 0 + 연필 켬: 조용하다", () => {
      const retro = makeFakeAudioContext();
      const shared = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(retro.audio, { pack: "retro", volume: 0 }, { getSharedContext: () => shared.audio }))({ pencilOn: true });
      expect(nodesOn(shared) + nodesOn(retro)).toBe(0);
    });

    it("전역 레트로 + 연필 끔 + 레트로가 깨어 있으면: 그대로 레트로 컨텍스트에서 낸다", () => {
      const retro = makeFakeAudioContext();
      const shared = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(retro.audio, { pack: "retro", volume: 0.5 }, { getSharedContext: () => shared.audio }))();
      expect(nodesOn(retro)).toBeGreaterThan(0);
      expect(nodesOn(shared)).toBe(0);
    });

    it("전역 레트로가 잠들어 있고 공유 컨텍스트가 깨어 있으면 공유 컨텍스트에서 낸다", () => {
      const retro = makeFakeAudioContext();
      retro.ctx.state = "suspended";
      const shared = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(retro.audio, { pack: "retro", volume: 0.5 }, { getSharedContext: () => shared.audio }))();
      expect(nodesOn(shared)).toBeGreaterThan(0);
      expect(nodesOn(retro)).toBe(0);
    });

    it("둘 다 잠들어 있으면 예약하지 않고 전역 팩만 깨운다", () => {
      const retro = makeFakeAudioContext();
      retro.ctx.state = "suspended";
      const shared = makeFakeAudioContext();
      shared.ctx.state = "suspended";
      const unlock = vi.fn();
      createStampSfxPlayer(depsFor(retro.audio, { pack: "retro", volume: 0.5 }, { unlock, getSharedContext: () => shared.audio }))();
      expect(unlock).toHaveBeenCalledTimes(1);
      expect(nodesOn(shared) + nodesOn(retro)).toBe(0);
    });

    it("연필 켬 + 공유 컨텍스트가 잠들어 있으면 예약하지 않고 공유 컨텍스트를 깨운다", () => {
      const retro = makeFakeAudioContext();
      const shared = makeFakeAudioContext();
      shared.ctx.state = "suspended";
      const unlock = vi.fn();
      const unlockShared = vi.fn();
      createStampSfxPlayer(depsFor(retro.audio, { pack: "retro", volume: 0.5 }, { unlock, unlockShared, getSharedContext: () => shared.audio }))({ pencilOn: true });
      expect(unlockShared).toHaveBeenCalledTimes(1);
      expect(unlock).not.toHaveBeenCalled();
      expect(nodesOn(shared) + nodesOn(retro)).toBe(0);
    });

    it("연필 켬인데 공유 컨텍스트를 못 얻으면(SSR) 조용히 넘어간다", () => {
      const retro = makeFakeAudioContext();
      expect(() =>
        createStampSfxPlayer(depsFor(retro.audio, { pack: "retro", volume: 0.5 }, { getSharedContext: () => null }))({ pencilOn: true }),
      ).not.toThrow();
      expect(nodesOn(retro)).toBe(0);
    });
  });

  describe("녹음 샘플(stamp.wav) 우선 재생", () => {
    const sampleBuffer = { duration: 0.4 } as unknown as AudioBuffer;
    const readySample = () => ({ buffers: () => [sampleBuffer], load: vi.fn(async () => {}) });
    const emptySample = () => ({ buffers: () => null, load: vi.fn(async () => {}) });

    it("샘플 파일이 저장소에 있다", () => {
      expect(STAMP_SAMPLE_URL).toBe("/sounds/stamp/stamp.wav");
      expect(existsSync(join(process.cwd(), "public", STAMP_SAMPLE_URL))).toBe(true);
    });

    it("샘플이 준비됐으면 합성 대신 샘플을 마스터 버스로 낸다", () => {
      const fake = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(fake.audio, { pack: "retro", volume: 0.5 }, { sample: readySample() }))();
      expect(fake.oscs).toHaveLength(0);
      expect(fake.noises).toHaveLength(1);
      const src = fake.noises[0];
      expect(src.buffer).toBe(sampleBuffer);
      const gain = fake.gains.find((g) => src.outputs.includes(g));
      expect(gain).toBeDefined();
      expect(gain!.outputs).toContain(fake.bus);
      expect(peakOf(gain!)).toBeCloseTo(0.5 * STAMP_SAMPLE_LEVEL);
      expect(peakOf(gain!)).toBeLessThanOrEqual(1);
    });

    it("마지막 타건음에 묻히지 않게 60ms 뒤에 예약한다(사각 → 쾅!)", () => {
      expect(STAMP_DELAY_SEC).toBeCloseTo(0.06);
      const sampled = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(sampled.audio, undefined, { sample: readySample() }))();
      expect(Number(sampled.noises[0].start.mock.calls[0][0])).toBeCloseTo(sampled.ctx.currentTime + STAMP_DELAY_SEC);
      const synth = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(synth.audio))();
      for (const s of [...synth.oscs, ...synth.noises]) {
        expect(Number(s.start.mock.calls[0][0])).toBeGreaterThanOrEqual(synth.ctx.currentTime + STAMP_DELAY_SEC - 1e-9);
      }
    });

    it("샘플 재생이 끝나면 노드를 정리한다", () => {
      const fake = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(fake.audio, undefined, { sample: readySample() }))();
      expect(fake.noises[0].stop).toHaveBeenCalled();
      fake.noises[0].onended?.();
      expect(fake.noises[0].disconnect).toHaveBeenCalled();
      for (const g of fake.gains) expect(g.disconnect).toHaveBeenCalled();
    });

    it("샘플이 아직 없으면 합성으로 폴백하고 샘플 받기를 시작한다", () => {
      const fake = makeFakeAudioContext();
      const sample = emptySample();
      createStampSfxPlayer(depsFor(fake.audio, undefined, { sample }))();
      expect(fake.oscs.length).toBeGreaterThan(0);
      expect(sample.load).toHaveBeenCalledWith(fake.audio);
    });

    it("합성 폴백은 폰 스피커 대역(220~900Hz) 펀치를 함께 낸다", () => {
      const fake = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(fake.audio))();
      const { startHz, endHz } = STAMP_SFX.punch;
      expect(startHz).toBeLessThanOrEqual(900);
      expect(endHz).toBeGreaterThanOrEqual(220);
      const punch = fake.oscs.find((o) => Number(o.frequency.setValueAtTime.mock.calls[0]?.[0]) === startHz);
      expect(punch).toBeDefined();
      expect(Number(punch!.frequency.exponentialRampToValueAtTime.mock.calls[0][0])).toBe(endHz);
    });

    it.each([
      ["전역 소리 끔(OFF) + 연필 켬", { pack: OFF, volume: 0.5 }, true],
      ["전역 레트로 + 연필 켬", { pack: "retro", volume: 0.5 }, true],
      ["일반 팩(나무)", { pack: "wood", volume: 0.5 }, false],
      ["일반 팩(레트로)", { pack: "retro", volume: 0.5 }, false],
    ])("%s: 샘플 도장음이 확실히 난다", (_name, settings, pencilOn) => {
      const global = makeFakeAudioContext();
      const shared = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(global.audio, settings, { sample: readySample(), getSharedContext: () => shared.audio }))({ pencilOn });
      expect(global.noises.length + shared.noises.length).toBe(1);
    });

    it.each([true, false])("음량 0 이면 연필 %s 여도 무음", (pencilOn) => {
      const global = makeFakeAudioContext();
      const shared = makeFakeAudioContext();
      createStampSfxPlayer(depsFor(global.audio, { pack: "wood", volume: 0 }, { sample: readySample(), getSharedContext: () => shared.audio }))({ pencilOn });
      expect(global.noises.length + shared.noises.length + global.oscs.length + shared.oscs.length).toBe(0);
    });

    it("잠든 컨텍스트를 깨운 뒤 곧 깨어나면 그때 한 번 낸다", () => {
      const fake = makeFakeAudioContext();
      fake.ctx.state = "suspended";
      const later: { fn: () => void; ms: number }[] = [];
      const unlock = vi.fn(() => {
        fake.ctx.state = "running";
      });
      createStampSfxPlayer(
        depsFor(fake.audio, undefined, { unlock, sample: readySample(), schedule: (fn, ms) => later.push({ fn, ms }) }),
      )();
      expect(unlock).toHaveBeenCalledTimes(1);
      expect(fake.noises).toHaveLength(0);
      expect(later).toHaveLength(1);
      expect(later[0].ms).toBe(STAMP_WAKE_RETRY_MS);
      later[0].fn();
      expect(fake.noises).toHaveLength(1);
    });

    it("깨우기를 기다려도 계속 잠들어 있으면 조용히 넘어간다(밀린 소리 없음)", () => {
      const fake = makeFakeAudioContext();
      fake.ctx.state = "suspended";
      const later: (() => void)[] = [];
      createStampSfxPlayer(depsFor(fake.audio, undefined, { unlock: vi.fn(), sample: readySample(), schedule: (fn) => later.push(fn) }))();
      later[0]();
      expect(fake.noises).toHaveLength(0);
    });

    it("preloadStampSound 는 SSR(window 없음)에서도 예외 없이 끝난다", async () => {
      await expect(preloadStampSound()).resolves.toBeUndefined();
    });

    it("prepareStampSound(제스처 때 프리로드)도 SSR 에서 예외 없이 끝난다", async () => {
      await expect(prepareStampSound()).resolves.toBeUndefined();
    });
  });
});
