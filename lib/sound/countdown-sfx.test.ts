import { describe, expect, it, vi } from "vitest";
import { createCountdownSfxPlayer, type CountdownSfxDeps } from "./countdown-sfx";
import { masterOutputOf } from "./master-bus";
import { OFF } from "./packs";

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
  const noises: FakeSource[] = [];
  const destination = { kind: "destination" };
  const node = <K extends FakeNode["kind"]>(kind: K) => ({ kind, connect: vi.fn((n: unknown) => n), disconnect: vi.fn() });
  const source = <K extends FakeNode["kind"]>(kind: K) => ({ ...node(kind), start: vi.fn(), stop: vi.fn(), onended: null });
  const ctx = {
    state: "running" as string,
    currentTime: 10,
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
    createBuffer: vi.fn((_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { length, getChannelData: () => data };
    }),
    createBufferSource: () => {
      const s: FakeSource & { buffer: unknown } = { ...source("noise"), buffer: null };
      noises.push(s);
      return s;
    },
  };
  const audio = ctx as unknown as AudioContext;
  // 공유 마스터 버스(오래 사는 노드)는 미리 만들고 효과음 노드 목록에서 뺀다
  const bus = masterOutputOf(audio);
  gains.length = 0;
  return { ctx, audio, oscs, gains, filters, noises, destination, bus };
};

const depsFor = (audio: AudioContext | null, settings = { pack: "retro", volume: 0.4 }): CountdownSfxDeps => ({
  getContext: () => audio,
  getSettings: () => settings,
});

/** 오실레이터가 처음 설정한 주파수(피치 엔벨로프 시작값) */
const startFreq = (osc: FakeOsc): number => Number(osc.frequency.setValueAtTime.mock.calls[0]?.[0]);
/** 피치 엔벨로프가 내려앉는 목표 주파수(=음정) */
const settledFreq = (osc: FakeOsc): number => {
  const ramp = osc.frequency.exponentialRampToValueAtTime.mock.calls[0];
  return ramp ? Number(ramp[0]) : startFreq(osc);
};
const startTime = (s: FakeSource): number => Number(s.start.mock.calls[0]?.[0]);
const stopTime = (s: FakeSource): number => Number(s.stop.mock.calls[0]?.[0]);

describe("카운트다운 효과음", () => {
  it("소리 끄기(OFF)면 아무 노드도 만들지 않는다", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio, { pack: OFF, volume: 0.5 }))(3);
    expect(fake.oscs).toHaveLength(0);
    expect(fake.gains).toHaveLength(0);
  });

  it("볼륨이 0 이면 아무 노드도 만들지 않는다", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio, { pack: "retro", volume: 0 }))("go");
    expect(fake.oscs).toHaveLength(0);
  });

  it("컨텍스트가 없으면(SSR·미지원 브라우저) 조용히 넘어간다", () => {
    expect(() => createCountdownSfxPlayer(depsFor(null))(3)).not.toThrow();
  });

  it("컨텍스트를 가져오다 예외가 나도 조용히 넘어간다", () => {
    const play = createCountdownSfxPlayer({
      getContext: () => {
        throw new Error("no audio");
      },
      getSettings: () => ({ pack: "retro", volume: 0.4 }),
    });
    expect(() => play("go")).not.toThrow();
  });

  it("노드를 만들다 예외가 나도(부분 지원 브라우저) 조용히 넘어가고 만든 노드는 정리한다", () => {
    const fake = makeFakeAudioContext();
    (fake.ctx as { createBiquadFilter: unknown }).createBiquadFilter = () => {
      throw new Error("unsupported");
    };
    expect(() => createCountdownSfxPlayer(depsFor(fake.audio))(2)).not.toThrow();
    for (const n of [...fake.gains, ...fake.oscs]) expect(n.disconnect).toHaveBeenCalled();
  });

  it("컨텍스트가 잠들어 있으면 예약하지 않고 깨우기만 한다(깨어날 때 몰아서 울리지 않게)", () => {
    const fake = makeFakeAudioContext();
    fake.ctx.state = "suspended";
    const unlock = vi.fn();
    createCountdownSfxPlayer({ ...depsFor(fake.audio), unlock })(3);
    expect(fake.oscs).toHaveLength(0);
    expect(unlock).toHaveBeenCalled();
  });

  it("unlock 이 없으면 context.resume 으로 깨운다", () => {
    const fake = makeFakeAudioContext();
    fake.ctx.state = "interrupted";
    createCountdownSfxPlayer(depsFor(fake.audio))("go");
    expect(fake.ctx.resume).toHaveBeenCalled();
    expect(fake.oscs).toHaveLength(0);
  });

  it("3·2·1 은 G4 → A4 → B4 로 한 음씩 올라간다", () => {
    const pitchOf = (cue: 3 | 2 | 1) => {
      const fake = makeFakeAudioContext();
      createCountdownSfxPlayer(depsFor(fake.audio))(cue);
      return Math.min(...fake.oscs.map(settledFreq));
    };
    expect(pitchOf(3)).toBeCloseTo(392, 0);
    expect(pitchOf(2)).toBeCloseTo(440, 0);
    expect(pitchOf(1)).toBeCloseTo(493.88, 0);
  });

  it("틱은 triangle 몸통 + 배음 sine + 짧은 노이즈 어택으로 만들고, 몸통 피치는 살짝 위에서 내려앉는다", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio))(3);
    const body = fake.oscs.find((o) => o.type === "triangle");
    expect(body).toBeDefined();
    expect(fake.oscs.some((o) => o.type === "sine" && settledFreq(o) > 392 * 1.9)).toBe(true);
    expect(startFreq(body!)).toBeGreaterThan(settledFreq(body!));
    expect(fake.noises).toHaveLength(1);
    expect(fake.filters.some((f) => f.type === "bandpass")).toBe(true);
  });

  it("틱은 짧게(0.25초 안에) 끝난다", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio))(1);
    for (const s of [...fake.oscs, ...fake.noises]) {
      expect(startTime(s)).toBeGreaterThanOrEqual(10);
      expect(stopTime(s) - 10).toBeLessThanOrEqual(0.25);
    }
  });

  it("시작!(go)은 C5 메이저 화음(C5·E5·G5)을 아래에서 위로 펼치고 0.4초 안에 끝난다", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio))("go");
    const chord = fake.oscs.filter((o) => o.type === "triangle").sort((a, b) => startTime(a) - startTime(b));
    expect(chord.map((o) => Math.round(settledFreq(o)))).toEqual([523, 659, 784]);
    expect(startTime(chord[1])).toBeGreaterThan(startTime(chord[0]));
    expect(startTime(chord[2])).toBeGreaterThan(startTime(chord[1]));
    for (const s of [...fake.oscs, ...fake.noises]) expect(stopTime(s) - 10).toBeLessThanOrEqual(0.4);
  });

  it("출력은 ctx.destination 이 아니라 마스터 버스(헤드룸 + 리미터)로 간다", () => {
    const fake = makeFakeAudioContext();
    const bus: unknown = masterOutputOf(fake.audio);
    createCountdownSfxPlayer(depsFor(fake.audio))("go");
    const lowpass = fake.filters.find((f) => f.type === "lowpass");
    expect(lowpass!.connect).toHaveBeenCalledWith(bus);
    const direct = [...fake.gains, ...fake.filters, ...fake.oscs, ...fake.noises].filter(
      (n) => n !== bus && n.connect.mock.calls.some((c) => c[0] === fake.destination),
    );
    expect(direct).toHaveLength(0);
  });

  it("모든 소리는 로우패스 필터를 지난 마스터 게인으로 모여 출력된다", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio))("go");
    const lowpass = fake.filters.find((f) => f.type === "lowpass");
    expect(lowpass).toBeDefined();
    expect(lowpass!.connect).toHaveBeenCalledWith(fake.bus);
    const intoBus = [...fake.gains, ...fake.filters, ...fake.oscs, ...fake.noises].filter((n) =>
      n.connect.mock.calls.some((c) => c[0] === fake.bus),
    );
    expect(intoBus).toEqual([lowpass]);
  });

  it("게인 엔벨로프는 0 이 아닌 아주 작은 값에서 시작해 지수 감쇠한다(클릭 노이즈 방지)", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio))(2);
    const envelopes = fake.gains.filter((g) => g.gain.exponentialRampToValueAtTime.mock.calls.length > 0);
    expect(envelopes.length).toBeGreaterThan(0);
    for (const g of envelopes) {
      const first = Number(g.gain.setValueAtTime.mock.calls[0]?.[0]);
      expect(first).toBeGreaterThan(0);
      expect(first).toBeLessThan(0.001);
      expect(g.gain.linearRampToValueAtTime).toHaveBeenCalled();
    }
  });

  it("마스터 볼륨은 설정 볼륨에 비례하고 너무 크지 않다", () => {
    const peakOf = (volume: number) => {
      const fake = makeFakeAudioContext();
      createCountdownSfxPlayer(depsFor(fake.audio, { pack: "retro", volume }))(3);
      const master = fake.gains.find((g) => g.connect.mock.calls.some((c) => (c[0] as FakeNode).kind === "filter" && (c[0] as FakeFilter).type === "lowpass"));
      return Number(master?.gain.setValueAtTime.mock.calls[0]?.[0]);
    };
    expect(peakOf(0.8)).toBeCloseTo(peakOf(0.4) * 2, 5);
    expect(peakOf(1)).toBeLessThanOrEqual(0.5);
  });

  it("모든 음원이 끝나면(onended) 만든 노드를 전부 disconnect 한다", () => {
    const fake = makeFakeAudioContext();
    createCountdownSfxPlayer(depsFor(fake.audio))("go");
    const sources = [...fake.oscs, ...fake.noises];
    expect(sources.length).toBeGreaterThan(0);
    for (const s of sources) expect(s.stop).toHaveBeenCalled();
    // 하나만 끝났을 때는 공유 버스를 끊지 않는다
    sources[0].onended?.();
    expect(fake.filters.find((f) => f.type === "lowpass")!.disconnect).not.toHaveBeenCalled();
    for (const s of sources.slice(1)) s.onended?.();
    for (const n of [...fake.oscs, ...fake.noises, ...fake.gains, ...fake.filters]) expect(n.disconnect).toHaveBeenCalled();
  });

  it("노이즈 버퍼는 컨텍스트마다 한 번만 만든다", () => {
    const fake = makeFakeAudioContext();
    const play = createCountdownSfxPlayer(depsFor(fake.audio));
    play(3);
    play(2);
    play(1);
    expect(fake.ctx.createBuffer).toHaveBeenCalledTimes(1);
  });
});
