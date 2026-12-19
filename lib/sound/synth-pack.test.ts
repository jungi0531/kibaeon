import { describe, expect, it, vi } from "vitest";
import { MAX_VOICES } from "./audio";
import { masterOutputOf } from "./master-bus";
import { createSharedAudioContext } from "./shared-context";
import { createSynthPack, type SynthPackDeps } from "./synth-pack";
import { SYNTH_PRESETS } from "./synth-presets";
import { createVoicePool } from "./voice-pool";

type Param = {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
};

const param = (): Param => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
});

interface FakeNode {
  kind: "osc" | "gain" | "filter" | "noise";
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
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

const makeFake = (state = "running") => {
  const oscs: FakeOsc[] = [];
  const gains: FakeGain[] = [];
  const filters: FakeFilter[] = [];
  const noises: (FakeSource & { buffer: unknown })[] = [];
  const destination = { kind: "destination" };
  const node = <K extends FakeNode["kind"]>(kind: K) => ({ kind, connect: vi.fn((n: unknown) => n), disconnect: vi.fn() });
  const source = <K extends FakeNode["kind"]>(kind: K) => ({ ...node(kind), start: vi.fn(), stop: vi.fn(), onended: null });
  const ctx = {
    state,
    currentTime: 5,
    sampleRate: 48_000,
    destination,
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
    close: vi.fn(async () => {
      ctx.state = "closed";
    }),
    createOscillator: () => {
      const o: FakeOsc = { ...source("osc"), type: "sine", frequency: param() };
      oscs.push(o);
      return o;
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
    createBuffer: vi.fn((_ch: number, length: number) => {
      const data = new Float32Array(length);
      return { length, getChannelData: () => data };
    }),
    createBufferSource: () => {
      const s = { ...source("noise"), buffer: null as unknown };
      noises.push(s);
      return s;
    },
  };
  const all = () => [...oscs, ...gains, ...filters, ...noises];
  const audio = ctx as unknown as AudioContext;
  // 공유 마스터 버스(오래 사는 노드)는 미리 만들고 타건 노드 목록에서 뺀다
  const bus = masterOutputOf(audio);
  gains.length = 0;
  return { ctx, audio, oscs, gains, filters, noises, destination, bus, all };
};

const depsFor = (fake: ReturnType<typeof makeFake>, over: Partial<SynthPackDeps> = {}): SynthPackDeps => ({
  audio: createSharedAudioContext({ createContext: () => fake.audio }),
  pool: createVoicePool(MAX_VOICES),
  random: () => 0.5,
  ...over,
});

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe("합성 타건음 팩(Web Audio)", () => {
  it("id·label 은 프리셋을 따른다", () => {
    const fake = makeFake();
    const pack = createSynthPack(SYNTH_PRESETS.wood, depsFor(fake));
    expect(pack.id).toBe("wood");
    expect(pack.label).toBe("나무");
  });

  it("한 번 누르면 프리셋의 레이어 수만큼 음원을 만들고 예약한다", () => {
    const fake = makeFake();
    createSynthPack(SYNTH_PRESETS.pebble, depsFor(fake)).play(1);
    expect(fake.oscs).toHaveLength(SYNTH_PRESETS.pebble.tones.length);
    expect(fake.noises).toHaveLength(SYNTH_PRESETS.pebble.noises.length);
    for (const s of [...fake.oscs, ...fake.noises]) {
      expect(Number(s.start.mock.calls[0]?.[0])).toBeGreaterThanOrEqual(5);
      expect(Number(s.stop.mock.calls[0]?.[0]) - 5).toBeLessThanOrEqual(SYNTH_PRESETS.pebble.durationSec + 0.04);
    }
  });

  it("사인파 피치 스윕: 시작 주파수에서 끝 주파수로 지수 램프", () => {
    const fake = makeFake();
    createSynthPack(SYNTH_PRESETS.water, depsFor(fake)).play(1);
    const body = fake.oscs[0];
    expect(body.type).toBe("sine");
    const start = Number(body.frequency.setValueAtTime.mock.calls[0][0]);
    const end = Number(body.frequency.exponentialRampToValueAtTime.mock.calls[0][0]);
    expect(end).toBeGreaterThan(start);
  });

  it("출력은 ctx.destination 이 아니라 마스터 버스(헤드룸 + 리미터)로 간다", () => {
    const fake = makeFake();
    const bus: unknown = masterOutputOf(fake.audio);
    createSynthPack(SYNTH_PRESETS.cloud, depsFor(fake)).play(1);
    const intoBus = fake.all().filter((n) => n !== bus && n.connect.mock.calls.some((c) => c[0] === bus));
    expect(intoBus).toHaveLength(1);
    expect((intoBus[0] as FakeFilter).type).toBe("lowpass");
    const intoDestination = fake.all().filter((n) => n !== bus && n.connect.mock.calls.some((c) => c[0] === fake.destination));
    expect(intoDestination).toHaveLength(0);
  });

  it("모든 소리는 마스터 게인 → 마스터 로우패스 하나로만 출력된다", () => {
    const fake = makeFake();
    createSynthPack(SYNTH_PRESETS.cloud, depsFor(fake)).play(1);
    const intoBus = fake.all().filter((n) => n.connect.mock.calls.some((c) => c[0] === fake.bus));
    expect(intoBus).toHaveLength(1);
    const lowpass = intoBus[0] as FakeFilter;
    expect(lowpass.type).toBe("lowpass");
    expect(Number(lowpass.frequency.setValueAtTime.mock.calls[0][0])).toBeCloseTo(SYNTH_PRESETS.cloud.masterLowpassHz, 3);
  });

  it("마스터 게인 = 볼륨 × 프리셋 게인(볼륨은 1 로 자름)", () => {
    const masterOf = (volume: number) => {
      const fake = makeFake();
      createSynthPack(SYNTH_PRESETS.wood, depsFor(fake)).play(volume);
      const master = fake.gains.find((g) =>
        g.connect.mock.calls.some((c) => (c[0] as FakeNode).kind === "filter" && fake.filters.at(0) === c[0]),
      );
      return Number(master?.gain.setValueAtTime.mock.calls[0]?.[0]);
    };
    expect(masterOf(0.5)).toBeCloseTo(SYNTH_PRESETS.wood.masterGain * 0.5, 6);
    expect(masterOf(3)).toBeCloseTo(SYNTH_PRESETS.wood.masterGain, 6);
  });

  it("엔벨로프는 0 이 아닌 작은 값에서 시작해 지수 감쇠(클릭 방지)", () => {
    const fake = makeFake();
    createSynthPack(SYNTH_PRESETS.pebble, depsFor(fake)).play(1);
    const envelopes = fake.gains.filter((g) => g.gain.exponentialRampToValueAtTime.mock.calls.length > 0);
    expect(envelopes).toHaveLength(SYNTH_PRESETS.pebble.tones.length + SYNTH_PRESETS.pebble.noises.length);
    for (const g of envelopes) {
      const first = Number(g.gain.setValueAtTime.mock.calls[0]?.[0]);
      expect(first).toBeGreaterThan(0);
      expect(first).toBeLessThan(0.001);
    }
  });

  it("노이즈 유지 구간(holdSec): 어택 끝 + hold 까지 최고점을 붙잡고 나서 감쇠한다", () => {
    const fake = makeFake();
    const held = SYNTH_PRESETS.pencil.noises.find((n) => (n.holdSec ?? 0) > 0);
    expect(held).toBeDefined();
    createSynthPack(SYNTH_PRESETS.pencil, depsFor(fake)).play(1);
    const holding = fake.gains.filter((g) =>
      g.gain.setValueAtTime.mock.calls.some((c) => Math.abs(Number(c[0]) - (held?.level ?? -1)) < 1e-9),
    );
    expect(holding.length).toBeGreaterThanOrEqual(1);
    const g = holding[0].gain;
    const attackEnd = Number(g.linearRampToValueAtTime.mock.calls[0][1]);
    const holdCall = g.setValueAtTime.mock.calls.find((c) => Math.abs(Number(c[0]) - (held?.level ?? -1)) < 1e-9);
    expect(Number(holdCall?.[1]) - attackEnd).toBeCloseTo(held?.holdSec ?? 0, 6);
  });

  it("볼륨 0 이하면 아무것도 만들지 않는다", () => {
    const fake = makeFake();
    createSynthPack(SYNTH_PRESETS.cloud, depsFor(fake)).play(0);
    expect(fake.all()).toHaveLength(0);
  });

  it("컨텍스트가 없으면(SSR·미지원) 조용히 넘어간다", () => {
    const pack = createSynthPack(SYNTH_PRESETS.cloud, {
      audio: createSharedAudioContext({ createContext: () => null }),
    });
    expect(() => pack.play(1)).not.toThrow();
  });

  it("매 타건 변주: 난수가 다르면 피치가 다르다", () => {
    const fake = makeFake();
    let r = 0;
    const pack = createSynthPack(SYNTH_PRESETS.pebble, depsFor(fake, { random: () => r }));
    pack.play(1);
    r = 0.99;
    pack.play(1);
    const pitch = (o: FakeOsc) => Number(o.frequency.setValueAtTime.mock.calls[0][0]);
    const n = SYNTH_PRESETS.pebble.tones.length;
    expect(pitch(fake.oscs[0])).not.toBeCloseTo(pitch(fake.oscs[n]), 1);
  });

  it("모든 음원이 끝나면(onended) 만든 노드를 전부 disconnect 한다", () => {
    const fake = makeFake();
    createSynthPack(SYNTH_PRESETS.wood, depsFor(fake)).play(1);
    const sources = [...fake.oscs, ...fake.noises];
    sources[0].onended?.();
    expect(fake.filters.find((f) => f.connect.mock.calls.some((c) => c[0] === fake.bus))!.disconnect).not.toHaveBeenCalled();
    for (const s of sources.slice(1)) s.onended?.();
    for (const n of fake.all()) expect(n.disconnect).toHaveBeenCalled();
  });

  it(`빠른 연타: 동시 보이스는 ${MAX_VOICES}개까지, 넘으면 가장 오래된 보이스를 멈추고 정리한다`, () => {
    const fake = makeFake();
    const pool = createVoicePool(MAX_VOICES);
    const pack = createSynthPack(SYNTH_PRESETS.cloud, depsFor(fake, { pool }));
    for (let i = 0; i < MAX_VOICES + 1; i++) pack.play(1);
    expect(pool.size()).toBe(MAX_VOICES);
    const firstVoiceOsc = fake.oscs[0];
    expect(firstVoiceOsc.stop.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(firstVoiceOsc.disconnect).toHaveBeenCalled();
  });

  it("끝난 보이스는 풀에서 빠진다", () => {
    const fake = makeFake();
    const pool = createVoicePool(MAX_VOICES);
    createSynthPack(SYNTH_PRESETS.cloud, depsFor(fake, { pool })).play(1);
    expect(pool.size()).toBe(1);
    for (const s of [...fake.oscs, ...fake.noises]) s.onended?.();
    expect(pool.size()).toBe(0);
  });

  it("노드를 만들다 예외가 나도 조용히 넘어가고 만든 노드는 정리한다", () => {
    const fake = makeFake();
    (fake.ctx as { createBiquadFilter: unknown }).createBiquadFilter = () => {
      throw new Error("unsupported");
    };
    const pool = createVoicePool(MAX_VOICES);
    expect(() => createSynthPack(SYNTH_PRESETS.pebble, depsFor(fake, { pool })).play(1)).not.toThrow();
    for (const n of fake.all()) expect(n.disconnect).toHaveBeenCalled();
    expect(pool.size()).toBe(0);
  });

  it("노이즈 버퍼는 컨텍스트마다 한 번만 만들고 팩끼리 함께 쓴다", () => {
    const fake = makeFake();
    const deps = depsFor(fake);
    const wood = createSynthPack(SYNTH_PRESETS.wood, deps);
    const pebble = createSynthPack(SYNTH_PRESETS.pebble, deps);
    wood.play(1);
    pebble.play(1);
    wood.play(1);
    expect(fake.ctx.createBuffer).toHaveBeenCalledTimes(1);
    expect(new Set(fake.noises.map((n) => n.buffer)).size).toBe(1);
  });

  it("5종 팩이 같은 매니저면 AudioContext 는 하나뿐이다", () => {
    const fake = makeFake();
    const createContext = vi.fn(() => fake.audio);
    const audio = createSharedAudioContext({ createContext });
    const packs = (["cloud", "wood", "water", "pebble", "pencil"] as const).map((id) => createSynthPack(SYNTH_PRESETS[id], { audio }));
    for (const p of packs) p.play(1);
    expect(createContext).toHaveBeenCalledTimes(1);
    for (const p of packs) expect(p.context?.()).toBe(fake.audio);
  });

  it("잠든 컨텍스트에는 바로 예약하지 않고, 깨어나면 그 누름을 한 번만 낸다", async () => {
    const fake = makeFake("suspended");
    const pack = createSynthPack(SYNTH_PRESETS.cloud, depsFor(fake));
    pack.play(1);
    pack.play(1);
    expect(fake.oscs).toHaveLength(0);
    expect(fake.ctx.resume).toHaveBeenCalled();
    await flush();
    expect(fake.oscs).toHaveLength(SYNTH_PRESETS.cloud.tones.length);
  });

  it("너무 늦게 깨어나면 지난 누름은 내지 않는다(몰아서 울리지 않게)", async () => {
    const fake = makeFake("suspended");
    let release: () => void = () => {};
    fake.ctx.resume = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = () => {
            fake.ctx.state = "running";
            r();
          };
        }),
    );
    let t = 0;
    const pack = createSynthPack(SYNTH_PRESETS.cloud, depsFor(fake, { now: () => t }));
    pack.play(1);
    t = 5000;
    release();
    await flush();
    expect(fake.oscs).toHaveLength(0);
  });

  it("prepare·unlock 은 공유 컨텍스트를 깨운다", async () => {
    const fake = makeFake("suspended");
    const pack = createSynthPack(SYNTH_PRESETS.water, depsFor(fake));
    await pack.prepare?.();
    expect(fake.ctx.state).toBe("running");
    fake.ctx.state = "interrupted";
    pack.unlock?.();
    expect(fake.ctx.resume).toHaveBeenCalledTimes(2);
  });
});
