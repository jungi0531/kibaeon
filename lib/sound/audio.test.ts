import { describe, expect, it, vi } from "vitest";
import { createSamplePack, type AudioDeps } from "./audio";

/** 가짜 AudioContext: 처음엔 suspended, resume 하면 running */
function fakeContext() {
  const starts: number[] = [];
  const gains: number[] = [];
  const ctx = {
    state: "suspended" as AudioContextState,
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
    decodeAudioData: vi.fn(async () => ({ duration: 0.1 }) as AudioBuffer),
    createBufferSource: () => ({
      buffer: null,
      connect: (n: unknown) => n,
      start: () => starts.push(1),
    }),
    createGain: () => {
      const g = { gain: { value: 1 }, connect: (n: unknown) => n };
      gains.push(0);
      return g;
    },
    destination: {},
  };
  return { ctx, starts, raw: ctx };
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe("createSamplePack", () => {
  it("페이지가 열릴 때 미리 받아 디코딩하고, 첫 누름에 바로 재생한다", async () => {
    const { ctx, starts } = fakeContext();
    const fetchBytes = vi.fn(async () => new ArrayBuffer(8));
    const deps: AudioDeps = { createContext: () => ctx as unknown as AudioContext, fetchBytes };
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, deps);

    await pack.preload?.();
    expect(fetchBytes).toHaveBeenCalledTimes(1);
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1);
    expect(ctx.state).toBe("suspended");

    pack.play(0.3);
    expect(ctx.resume).toHaveBeenCalled();
    await flush();
    expect(starts.length).toBe(1);
  });

  it("디코딩 전에 누르면 디코딩이 끝나는 대로 그 누름을 재생한다", async () => {
    const { ctx, starts } = fakeContext();
    let release: (b: ArrayBuffer) => void = () => {};
    const fetchBytes = () => new Promise<ArrayBuffer>((r) => (release = r));
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, { createContext: () => ctx as unknown as AudioContext, fetchBytes });
    void pack.preload?.();
    pack.play(0.3);
    expect(starts.length).toBe(0);
    release(new ArrayBuffer(8));
    await flush();
    expect(starts.length).toBe(1);
  });

  it("너무 늦게 준비되면 지난 누름은 재생하지 않는다", async () => {
    const { ctx, starts } = fakeContext();
    let release: (b: ArrayBuffer) => void = () => {};
    const fetchBytes = () => new Promise<ArrayBuffer>((r) => (release = r));
    let t = 0;
    const pack = createSamplePack(
      { id: "t", label: "t", url: "/s.wav" },
      { createContext: () => ctx as unknown as AudioContext, fetchBytes, now: () => t },
    );
    pack.play(0.3);
    t = 5000;
    release(new ArrayBuffer(8));
    await flush();
    expect(starts.length).toBe(0);
  });

  it("Web Audio 가 없으면 미리 받아 둔 audio 로 첫 누름을 재생한다", async () => {
    const play = vi.fn(async () => {});
    const el = { preload: "", volume: 1, play, cloneNode: () => ({ volume: 1, play }) };
    const pack = createSamplePack(
      { id: "t", label: "t", url: "/s.wav" },
      { createContext: () => null, fetchBytes: async () => new ArrayBuffer(8), createAudio: () => el as unknown as HTMLAudioElement },
    );
    await pack.preload?.();
    expect(el.preload).toBe("auto");
    pack.play(0.5);
    expect(play).toHaveBeenCalledTimes(1);
  });
});

/** 상태를 바꿀 수 있는 가짜 컨텍스트 */
function controllable(initial = "running") {
  const starts: number[] = [];
  const listeners: (() => void)[] = [];
  const ctx = {
    state: initial as string,
    resumeImpl: async () => {
      ctx.state = "running";
    },
    resume: vi.fn(() => ctx.resumeImpl()),
    close: vi.fn(async () => {
      ctx.state = "closed";
    }),
    addEventListener: (_: string, fn: () => void) => listeners.push(fn),
    decodeAudioData: vi.fn(async () => ({ duration: 0.1 }) as AudioBuffer),
    createBufferSource: () => ({
      buffer: null,
      onended: null,
      connect: (n: unknown) => n,
      disconnect: () => {},
      stop: () => {},
      start: () => starts.push(1),
    }),
    createGain: () => ({ gain: { value: 1 }, connect: (n: unknown) => n, disconnect: () => {} }),
    destination: {},
  };
  return { ctx, starts };
}

describe("오디오가 잠들거나 닫힌 뒤 복구", () => {
  it("나중에 suspended 가 되어도 다음 누름에서 resume 하고 재생한다", async () => {
    const a = controllable("suspended");
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => a.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
    });
    await pack.preload?.();
    pack.play(0.3);
    await flush();
    expect(a.starts.length).toBe(1);
    // 한참 뒤 잠듦
    a.ctx.state = "suspended";
    a.ctx.resume.mockClear();
    pack.play(0.3);
    expect(a.ctx.resume).toHaveBeenCalledTimes(1);
    await flush();
    expect(a.ctx.state).toBe("running");
    expect(a.starts.length).toBe(2);
  });

  it("사파리 interrupted 상태에서도 resume 한다", async () => {
    const a = controllable("suspended");
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => a.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
    });
    await pack.preload?.();
    pack.play(0.3);
    await flush();
    a.ctx.state = "interrupted";
    a.ctx.resume.mockClear();
    pack.unlock?.();
    expect(a.ctx.resume).toHaveBeenCalledTimes(1);
    await flush();
    pack.play(0.3);
    expect(a.starts.length).toBe(2);
  });

  it("컨텍스트가 closed 면 새로 만들어 재생한다", async () => {
    const a = controllable("suspended");
    const b = controllable("suspended");
    const contexts = [a, b];
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => contexts.shift()!.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
    });
    await pack.preload?.();
    pack.play(0.3);
    await flush();
    a.ctx.state = "closed";
    pack.play(0.3);
    await flush();
    expect(b.starts.length).toBe(1);
    expect(b.ctx.resume).toHaveBeenCalled();
  });

  it("resume 이 거부되면 새 컨텍스트에서 그 누름을 재생한다", async () => {
    const a = controllable("suspended");
    const b = controllable("running");
    const contexts = [a, b];
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => contexts.shift()!.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
    });
    await pack.preload?.();
    a.ctx.resumeImpl = async () => {
      throw new Error("resume failed");
    };
    pack.play(0.3);
    await flush();
    await flush();
    expect(b.starts.length).toBe(1);
    pack.play(0.3);
    expect(b.starts.length).toBe(2);
  });

  it("동시에 나는 소리는 최대 개수로 제한한다", async () => {
    const a = controllable("running");
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => a.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
    });
    await pack.preload?.();
    for (let i = 0; i < 30; i++) pack.play(0.3);
    expect(a.starts.length).toBe(30);
  });
});

describe("잠든 동안에도 소리가 나게 (HTMLAudio 예비)", () => {
  const mkAudio = () => {
    const plays: number[] = [];
    const make = () => {
      const el = {
        preload: "",
        volume: 1,
        currentTime: 0,
        paused: true,
        ended: false,
        play: vi.fn(async () => {
          plays.push(el.volume);
          el.paused = false;
        }),
        pause: vi.fn(() => {
          el.paused = true;
        }),
        cloneNode: () => make(),
      };
      return el;
    };
    return { plays, createAudio: () => make() as unknown as HTMLAudioElement };
  };

  it("interrupted 인데 resume 이 계속 안 깨우면 그 누름은 HTMLAudio 로 낸다", async () => {
    const a = controllable("running");
    const fb = mkAudio();
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => a.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
      createAudio: fb.createAudio,
    });
    await pack.preload?.();
    pack.play(0.3);
    expect(a.starts.length).toBe(1);
    expect(fb.plays.length).toBe(0);

    a.ctx.state = "interrupted";
    a.ctx.resumeImpl = async () => {}; // 깨어나지 않음
    pack.play(0.4);
    expect(a.ctx.resume).toHaveBeenCalled();
    await flush();
    expect(fb.plays).toEqual([0.4]);
    // 잠든 컨텍스트에 쌓아 두지 않는다(나중에 한꺼번에 울리지 않게)
    expect(a.starts.length).toBe(1);
  });

  it("suspended 에서 resume 이 곧 성공하면 Web Audio 로만 낸다", async () => {
    const a = controllable("suspended");
    const fb = mkAudio();
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => a.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
      createAudio: fb.createAudio,
    });
    await pack.preload?.();
    pack.play(0.3);
    await flush();
    expect(a.starts.length).toBe(1);
    expect(fb.plays.length).toBe(0);
  });

  it("잠든 채로 여러 번 눌러도 소리 수 제한 때문에 멈추지 않는다", async () => {
    const a = controllable("running");
    const fb = mkAudio();
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => a.ctx as unknown as AudioContext,
      fetchBytes: async () => new ArrayBuffer(8),
      createAudio: fb.createAudio,
    });
    await pack.preload?.();
    a.ctx.state = "interrupted";
    a.ctx.resumeImpl = async () => {};
    for (let i = 0; i < 30; i++) pack.play(0.3);
    await flush();
    expect(fb.plays.length).toBe(30);
  });
});

describe("공유 AudioContext", () => {
  it("팩의 context() 는 키 소리와 같은 컨텍스트를 돌려준다(다른 효과음이 함께 쓴다)", async () => {
    const { ctx } = fakeContext();
    const createContext = vi.fn(() => ctx as unknown as AudioContext);
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, { createContext, fetchBytes: async () => new ArrayBuffer(8) });
    await pack.preload?.();
    expect(pack.context?.()).toBe(ctx);
    expect(pack.context?.()).toBe(ctx);
    expect(createContext).toHaveBeenCalledTimes(1);
  });
});

describe("레트로 샘플 팩 출력", () => {
  it("재생 노드는 ctx.destination 이 아니라 마스터 버스(헤드룸 + 리미터)로 간다", async () => {
    const destination = { kind: "destination" };
    const links: [unknown, unknown][] = [];
    const node = <T extends object>(extra: T) => {
      const n = {
        ...extra,
        connect: (target: unknown) => {
          links.push([n, target]);
          return target;
        },
        disconnect: () => {},
      };
      return n;
    };
    const ctx = {
      state: "running",
      destination,
      decodeAudioData: vi.fn(async () => ({ duration: 0.1 }) as AudioBuffer),
      createBufferSource: () => node({ buffer: null, onended: null, stop: () => {}, start: () => {} }),
      createGain: () => node({ gain: { value: 1 } }),
    };
    const { masterOutputOf } = await import("./master-bus");
    const audio = ctx as unknown as AudioContext;
    const bus = masterOutputOf(audio);
    const pack = createSamplePack({ id: "t", label: "t", url: "/s.wav" }, {
      createContext: () => audio,
      fetchBytes: async () => new ArrayBuffer(8),
    });
    await pack.preload?.();
    pack.play(0.5);
    const fromOthers = links.filter(([from]) => from !== bus);
    expect(fromOthers.some(([, to]) => to === bus)).toBe(true);
    expect(fromOthers.some(([, to]) => to === destination)).toBe(false);
  });
});
