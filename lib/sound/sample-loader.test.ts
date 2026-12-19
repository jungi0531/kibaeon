import { describe, expect, it, vi } from "vitest";
import { createSampleLoader } from "./sample-loader";

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

const fakeCtx = (decode: (bytes: ArrayBuffer) => Promise<AudioBuffer> = async (b) => ({ length: b.byteLength }) as unknown as AudioBuffer) => {
  const decodeAudioData = vi.fn(decode);
  return { ctx: { decodeAudioData } as unknown as AudioContext, decodeAudioData };
};

describe("샘플 로더(병렬 fetch + decode 캐시)", () => {
  it("처음엔 버퍼가 없고, load 하면 모든 URL 을 병렬로 받아 디코딩한다", async () => {
    const fetchBytes = vi.fn(async (url: string) => new ArrayBuffer(url.length));
    const loader = createSampleLoader(["/a.wav", "/bb.wav"], fetchBytes);
    expect(loader.buffers()).toBeNull();
    const { ctx, decodeAudioData } = fakeCtx();
    await loader.load(ctx);
    expect(fetchBytes).toHaveBeenCalledTimes(2);
    expect(fetchBytes.mock.calls.map((c) => c[0])).toEqual(["/a.wav", "/bb.wav"]);
    expect(decodeAudioData).toHaveBeenCalledTimes(2);
    expect(loader.buffers()).toHaveLength(2);
  });

  it("받는 중에 여러 번 불러도 fetch 는 한 번만(중복 방지)", async () => {
    const fetchBytes = vi.fn(async () => new ArrayBuffer(4));
    const loader = createSampleLoader(["/a.wav"], fetchBytes);
    const { ctx } = fakeCtx();
    const p1 = loader.load(ctx);
    const p2 = loader.load(ctx);
    await Promise.all([p1, p2]);
    await loader.load(ctx);
    expect(fetchBytes).toHaveBeenCalledTimes(1);
  });

  it("디코딩에는 받은 바이트의 복사본을 넘긴다(decodeAudioData 가 버퍼를 가져가므로)", async () => {
    const original = new ArrayBuffer(8);
    const loader = createSampleLoader(["/a.wav"], async () => original);
    const { ctx, decodeAudioData } = fakeCtx();
    await loader.load(ctx);
    expect(decodeAudioData.mock.calls[0][0]).not.toBe(original);
    expect(decodeAudioData.mock.calls[0][0].byteLength).toBe(8);
  });

  it("네트워크 오류면 버퍼 없이 끝나고(예외 없음), 다음 기회에 다시 시도한다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let fail = true;
    const fetchBytes = vi.fn(async () => {
      if (fail) throw new Error("offline");
      return new ArrayBuffer(4);
    });
    const loader = createSampleLoader(["/a.wav", "/b.wav"], fetchBytes);
    const { ctx } = fakeCtx();
    await expect(loader.load(ctx)).resolves.toBeUndefined();
    expect(loader.buffers()).toBeNull();
    fail = false;
    await loader.load(ctx);
    expect(loader.buffers()).toHaveLength(2);
    warn.mockRestore();
  });

  it("디코딩이 실패해도 예외 없이 버퍼 없음, 다시 시도하면 받은 바이트로 다시 디코딩한다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchBytes = vi.fn(async () => new ArrayBuffer(4));
    const loader = createSampleLoader(["/a.wav"], fetchBytes);
    const bad = fakeCtx(async () => {
      throw new Error("bad data");
    });
    await loader.load(bad.ctx);
    expect(loader.buffers()).toBeNull();
    const good = fakeCtx();
    await loader.load(good.ctx);
    expect(loader.buffers()).toHaveLength(1);
    expect(fetchBytes).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("decodeAudioData 가 없는 환경에서도 예외 없이 버퍼 없음", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const loader = createSampleLoader(["/a.wav"], async () => new ArrayBuffer(4));
    await loader.load({} as AudioContext);
    expect(loader.buffers()).toBeNull();
    warn.mockRestore();
  });

  it("fetchBytes 가 동기 예외를 던져도 조용히 넘어간다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const loader = createSampleLoader(["/a.wav"], () => {
      throw new Error("no fetch");
    });
    const { ctx } = fakeCtx();
    await expect(loader.load(ctx)).resolves.toBeUndefined();
    await flush();
    expect(loader.buffers()).toBeNull();
    warn.mockRestore();
  });

  it("URL 이 없으면 아무것도 받지 않고 버퍼 없음", async () => {
    const fetchBytes = vi.fn(async () => new ArrayBuffer(4));
    const loader = createSampleLoader([], fetchBytes);
    await loader.load(fakeCtx().ctx);
    expect(fetchBytes).not.toHaveBeenCalled();
    expect(loader.buffers()).toBeNull();
  });
});
