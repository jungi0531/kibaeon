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
