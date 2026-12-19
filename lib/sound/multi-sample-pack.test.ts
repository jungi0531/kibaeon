import { describe, expect, it, vi } from "vitest";
import { MAX_VOICES } from "./audio";
import { masterOutputOf } from "./master-bus";
import { MULTI_SAMPLE_LEVEL, createMultiSamplePack, type MultiSamplePackDeps } from "./multi-sample-pack";
import { SAMPLE_VARIATION } from "./sample-variation";
import { createSharedAudioContext } from "./shared-context";
import { SYNTH_PRESETS } from "./synth-presets";
import { createVoicePool } from "./voice-pool";

const param = () => ({
  value: 1,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
});

interface Linkable {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

const linkable = (): Linkable => ({ connect: vi.fn((n: unknown) => n), disconnect: vi.fn() });

const scheduled = () => ({ ...linkable(), start: vi.fn(), stop: vi.fn(), onended: null as (() => void) | null });

type SampleSource = ReturnType<typeof scheduled> & { buffer: unknown; playbackRate: ReturnType<typeof param> };

const makeFake = (state = "running") => {
  const destination = { kind: "destination" };
  const samples: SampleSource[] = [];
  const noiseSources: SampleSource[] = [];
  const oscs: ReturnType<typeof scheduled>[] = [];
  const gains: (Linkable & { gain: ReturnType<typeof param> })[] = [];
  let decoded = 0;
  const ctx = {
    state,
    currentTime: 2,
    sampleRate: 48_000,
    destination,
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
    decodeAudioData: vi.fn(async () => ({ id: decoded++, duration: 0.1 }) as unknown as AudioBuffer),
    createBuffer: (_c: number, length: number) => {
      const data = new Float32Array(length);
      return { length, getChannelData: () => data };
    },
    createBufferSource: () => {
      const s: SampleSource = { ...scheduled(), buffer: null, playbackRate: param() };
      // 버퍼가 붙기 전이라 여기서는 아직 모른다: start 때 분류한다
      s.start = vi.fn(() => {
        const isSample = typeof s.buffer === "object" && s.buffer !== null && "id" in (s.buffer as object);
        (isSample ? samples : noiseSources).push(s);
      });
      return s;
    },
    createGain: () => {
      const g = { ...linkable(), gain: param() };
      gains.push(g);
      return g;
    },
    createOscillator: () => {
      const o = { ...scheduled(), type: "sine", frequency: param() };
      oscs.push(o);
      return o;
    },
    createBiquadFilter: () => ({ ...linkable(), type: "lowpass", frequency: param(), Q: param() }),
  };
  const audio = ctx as unknown as AudioContext;
  const bus = masterOutputOf(audio);
  gains.length = 0;
  return { ctx, audio, bus, destination, samples, noiseSources, oscs, gains };
};

const URLS = ["/s/01.wav", "/s/02.wav", "/s/03.wav", "/s/04.wav"];

const depsFor = (fake: ReturnType<typeof makeFake>, over: Partial<MultiSamplePackDeps> = {}): MultiSamplePackDeps => ({
  audio: createSharedAudioContext({ createContext: () => fake.audio }),
  pool: createVoicePool(MAX_VOICES),
  random: () => 0.5,
  fetchBytes: async () => new ArrayBuffer(16),
  ...over,
});

const packFor = (fake: ReturnType<typeof makeFake>, over: Partial<MultiSamplePackDeps> = {}) =>
  createMultiSamplePack({ preset: SYNTH_PRESETS.pencil, urls: URLS }, depsFor(fake, over));

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe("다중 원샷 샘플 팩", () => {
  it("id·label 은 프리셋을 따른다", () => {
    const pack = packFor(makeFake());
    expect(pack.id).toBe("pencil");
    expect(pack.label).toBe("연필");
  });

  it("preload 하면 4개 WAV 를 받아 디코딩하고, 그 뒤에는 샘플로 재생한다(합성 아님)", async () => {
    const fake = makeFake();
    const fetchBytes = vi.fn(async () => new ArrayBuffer(16));
    const pack = packFor(fake, { fetchBytes });
    await pack.preload?.();
    expect(fetchBytes).toHaveBeenCalledTimes(4);
    expect(fake.ctx.decodeAudioData).toHaveBeenCalledTimes(4);
    pack.play(1);
    expect(fake.samples).toHaveLength(1);
    expect(fake.oscs).toHaveLength(0);
  });

  it("prepare 도 샘플을 받아 둔다(중복 fetch 없음)", async () => {
    const fake = makeFake();
    const fetchBytes = vi.fn(async () => new ArrayBuffer(16));
    const pack = packFor(fake, { fetchBytes });
    await Promise.all([pack.prepare?.(), pack.preload?.(), pack.prepare?.()]);
    expect(fetchBytes).toHaveBeenCalledTimes(4);
  });

  it("샘플 디코딩 전에는 합성 소리로 폴백하고(무음 공백 없음), 받기를 시작한다", async () => {
    const fake = makeFake();
    const fetchBytes = vi.fn(async () => new ArrayBuffer(16));
    const pack = packFor(fake, { fetchBytes });
    pack.play(1);
    expect(fake.oscs.length + fake.noiseSources.length).toBeGreaterThan(0);
    expect(fake.samples).toHaveLength(0);
    expect(fetchBytes).toHaveBeenCalled();
    await flush();
    pack.play(1);
    expect(fake.samples).toHaveLength(1);
  });

  it("네트워크 오류면 합성 폴백으로 계속 나고 예외가 없으며, 다음 기회에 다시 받는다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fake = makeFake();
    let offline = true;
    const fetchBytes = vi.fn(async () => {
      if (offline) throw new Error("offline");
      return new ArrayBuffer(16);
    });
    const pack = packFor(fake, { fetchBytes });
    await pack.preload?.();
    expect(() => pack.play(1)).not.toThrow();
    expect(fake.oscs.length + fake.noiseSources.length).toBeGreaterThan(0);
    expect(fake.samples).toHaveLength(0);
    offline = false;
    await flush();
    pack.play(1);
    await flush();
    pack.play(1);
    expect(fake.samples.length).toBeGreaterThan(0);
    warn.mockRestore();
  });

  it("연달아 쳐도 같은 샘플이 두 번 이어지지 않는다(머신건 효과 방지)", async () => {
    const fake = makeFake();
    let i = 0;
    const randoms = [0.1, 0.9, 0.4, 0.6, 0.2, 0.8, 0.0, 0.99];
    const pack = packFor(fake, { random: () => randoms[i++ % randoms.length] });
    await pack.preload?.();
    for (let n = 0; n < 30; n++) pack.play(0.5);
    const ids = fake.samples.map((s) => (s.buffer as { id: number }).id);
    expect(new Set(ids).size).toBeGreaterThan(1);
    for (let n = 1; n < ids.length; n++) expect(ids[n]).not.toBe(ids[n - 1]);
  });

  it("미세 피치(playbackRate)·게인 변주, 최종 게인은 음량 × 팩 레벨을 넘지 않는다", async () => {
    const fake = makeFake();
    const pack = packFor(fake, { random: () => 1 });
    await pack.preload?.();
    pack.play(0.8);
    const s = fake.samples[0];
    const rate = Number(s.playbackRate.setValueAtTime.mock.calls[0]?.[0] ?? s.playbackRate.value);
    expect(rate).toBeLessThanOrEqual(1 + SAMPLE_VARIATION.pitch + 1e-9);
    expect(rate).toBeGreaterThanOrEqual(1 - SAMPLE_VARIATION.pitch - 1e-9);
    const g = fake.gains.find((x) => s.connect.mock.calls.some((c) => c[0] === x));
    expect(g).toBeDefined();
    const level = Number(g!.gain.setValueAtTime.mock.calls[0]?.[0]);
    expect(level).toBeGreaterThan(0);
    expect(level).toBeLessThanOrEqual(0.8 * MULTI_SAMPLE_LEVEL + 1e-9);
  });

  it("출력은 마스터 버스(헤드룸 + 리미터)로 간다", async () => {
    const fake = makeFake();
    const pack = packFor(fake);
    await pack.preload?.();
    pack.play(1);
    expect(fake.gains.some((g) => g.connect.mock.calls.some((c) => c[0] === fake.bus))).toBe(true);
    expect(fake.gains.some((g) => g.connect.mock.calls.some((c) => c[0] === fake.destination))).toBe(false);
  });

  it("음량 0 이면 아무것도 만들지 않는다", async () => {
    const fake = makeFake();
    const pack = packFor(fake);
    await pack.preload?.();
    pack.play(0);
    expect(fake.samples).toHaveLength(0);
    expect(fake.oscs).toHaveLength(0);
  });

  it("재생이 끝나면(onended) 노드를 끊고 보이스 풀에서 뺀다", async () => {
    const fake = makeFake();
    const pool = createVoicePool(MAX_VOICES);
    const pack = packFor(fake, { pool });
    await pack.preload?.();
    pack.play(1);
    expect(pool.size()).toBe(1);
    const s = fake.samples[0];
    s.onended?.();
    expect(s.disconnect).toHaveBeenCalled();
    expect(fake.gains[0].disconnect).toHaveBeenCalled();
    expect(pool.size()).toBe(0);
  });

  it("초당 15타처럼 몰아쳐도 동시 보이스는 MAX_VOICES 를 넘지 않고, 밀려난 보이스는 멈추고 정리한다", async () => {
    const fake = makeFake();
    const pool = createVoicePool(MAX_VOICES);
    const pack = packFor(fake, { pool });
    await pack.preload?.();
    for (let n = 0; n < MAX_VOICES + 5; n++) pack.play(1);
    expect(pool.size()).toBe(MAX_VOICES);
    for (const s of fake.samples.slice(0, 5)) {
      expect(s.stop).toHaveBeenCalled();
      expect(s.disconnect).toHaveBeenCalled();
    }
  });

  it("합성 폴백과 같은 보이스 풀을 함께 쓴다", async () => {
    const fake = makeFake();
    const pool = createVoicePool(MAX_VOICES);
    const pack = packFor(fake, { pool });
    pack.play(1); // 합성 폴백
    await flush();
    pack.play(1); // 샘플
    expect(pool.size()).toBe(2);
  });

  it("잠든 컨텍스트에는 바로 예약하지 않고, 깨어나면 마지막 누름을 한 번만 낸다", async () => {
    const fake = makeFake();
    const pack = packFor(fake);
    await pack.preload?.();
    fake.ctx.state = "suspended";
    pack.play(1);
    pack.play(1);
    expect(fake.samples).toHaveLength(0);
    await flush();
    expect(fake.samples).toHaveLength(1);
  });

  it("노드를 만들다 예외가 나도 조용히 넘어가고 다음 누름은 계속 난다", async () => {
    const fake = makeFake();
    const pack = packFor(fake);
    await pack.preload?.();
    const original = fake.ctx.createBufferSource;
    fake.ctx.createBufferSource = () => {
      throw new Error("boom");
    };
    expect(() => pack.play(1)).not.toThrow();
    fake.ctx.createBufferSource = original;
    pack.play(1);
    expect(fake.samples).toHaveLength(1);
  });

  it("컨텍스트를 못 만들면(SSR) 조용히 넘어간다", async () => {
    const pack = createMultiSamplePack(
      { preset: SYNTH_PRESETS.wood, urls: URLS },
      { audio: createSharedAudioContext({ createContext: () => null }), fetchBytes: async () => new ArrayBuffer(4) },
    );
    await expect(pack.preload?.()).resolves.toBeUndefined();
    expect(() => pack.play(1)).not.toThrow();
  });

  it("페이지 로드 때 제스처 없는 resume 이 영원히 pending 이어도, 미리듣기(prepare + play) 때 샘플을 실제로 start 한다(회귀)", async () => {
    const fake = makeFake("suspended");
    let gesture = false;
    fake.ctx.resume = vi.fn(() => {
      if (!gesture) return new Promise<void>(() => {}); // 크롬·사파리: 제스처 없으면 영원히 pending
      fake.ctx.state = "running";
      return Promise.resolve();
    });
    const pack = packFor(fake);
    await pack.preload?.(); // 페이지 로드: 공유 컨텍스트가 만들어지고 디코딩된다
    pack.unlock?.(); // pageshow·focus: 제스처 없음
    await flush();
    expect(fake.ctx.state).toBe("suspended");

    gesture = true; // 사용자가 미리듣기를 누른다
    void pack.prepare?.();
    pack.play(1);
    await flush();
    expect(fake.ctx.state).toBe("running");
    expect(fake.samples).toHaveLength(1);
    expect(fake.samples[0]?.start).toHaveBeenCalledTimes(1);
  });

  it("pending resume 이후 첫 누름(play 만)도 resume 을 새로 불러 소리를 낸다(회귀)", async () => {
    const fake = makeFake("suspended");
    let gesture = false;
    fake.ctx.resume = vi.fn(() => {
      if (!gesture) return new Promise<void>(() => {});
      fake.ctx.state = "running";
      return Promise.resolve();
    });
    const pack = packFor(fake);
    await pack.preload?.();
    pack.unlock?.();
    gesture = true;
    pack.play(1);
    await flush();
    expect(fake.samples).toHaveLength(1);
  });
});
