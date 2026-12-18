import { describe, expect, it, vi } from "vitest";
import { createSharedAudioContext } from "./shared-context";

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function fakeContext(initial = "suspended") {
  const ctx = {
    state: initial as string,
    resumeImpl: async () => {
      ctx.state = "running";
    },
    resume: vi.fn(() => ctx.resumeImpl()),
    close: vi.fn(async () => {
      ctx.state = "closed";
    }),
  };
  return ctx;
}

const asCtx = (c: ReturnType<typeof fakeContext>) => c as unknown as AudioContext;

describe("공유 AudioContext 매니저", () => {
  it("처음 부를 때 한 번만 만들고 같은 컨텍스트를 돌려준다(lazy)", () => {
    const created = fakeContext();
    const createContext = vi.fn(() => asCtx(created));
    const shared = createSharedAudioContext({ createContext });
    expect(createContext).not.toHaveBeenCalled();
    expect(shared.context()).toBe(created);
    expect(shared.context()).toBe(created);
    expect(createContext).toHaveBeenCalledTimes(1);
  });

  it("닫힌(closed) 컨텍스트는 새로 만든다", () => {
    const first = fakeContext("running");
    const second = fakeContext("running");
    const createContext = vi.fn().mockReturnValueOnce(asCtx(first)).mockReturnValueOnce(asCtx(second));
    const shared = createSharedAudioContext({ createContext });
    expect(shared.context()).toBe(first);
    first.state = "closed";
    expect(shared.context()).toBe(second);
  });

  it("만들기에 실패하면(SSR·미지원·예외) null, 다음에 다시 시도한다", () => {
    const ok = fakeContext();
    const createContext = vi
      .fn<() => AudioContext | null>()
      .mockImplementationOnce(() => {
        throw new Error("too many contexts");
      })
      .mockReturnValueOnce(null)
      .mockReturnValueOnce(asCtx(ok));
    const shared = createSharedAudioContext({ createContext });
    expect(shared.context()).toBeNull();
    expect(shared.context()).toBeNull();
    expect(shared.context()).toBe(ok);
  });

  it("unlock 은 잠든(suspended·interrupted) 컨텍스트를 깨운다", async () => {
    for (const state of ["suspended", "interrupted"]) {
      const c = fakeContext(state);
      const shared = createSharedAudioContext({ createContext: () => asCtx(c) });
      shared.context();
      shared.unlock();
      expect(c.resume).toHaveBeenCalledTimes(1);
      await flush();
      expect(c.state).toBe("running");
    }
  });

  it("unlock 은 아직 쓰지 않은 팩 때문에 컨텍스트를 새로 만들지 않는다", () => {
    const createContext = vi.fn(() => asCtx(fakeContext()));
    createSharedAudioContext({ createContext }).unlock();
    expect(createContext).not.toHaveBeenCalled();
  });

  it("running 이면 resume 을 부르지 않는다", () => {
    const c = fakeContext("running");
    const shared = createSharedAudioContext({ createContext: () => asCtx(c) });
    shared.context();
    shared.unlock();
    expect(c.resume).not.toHaveBeenCalled();
  });

  it("resume 이 거부되면 새 컨텍스트로 바꾸고 옛 것은 닫는다", async () => {
    const broken = fakeContext("suspended");
    broken.resumeImpl = async () => {
      throw new Error("denied");
    };
    const fresh = fakeContext("running");
    const createContext = vi.fn().mockReturnValueOnce(asCtx(broken)).mockReturnValueOnce(asCtx(fresh));
    const shared = createSharedAudioContext({ createContext });
    shared.context();
    shared.unlock();
    await flush();
    expect(shared.context()).toBe(fresh);
    expect(broken.close).toHaveBeenCalled();
  });

  it("prepare 는 (사용자 제스처 안에서) 만들고 깨운 뒤 끝난다", async () => {
    const c = fakeContext("suspended");
    const shared = createSharedAudioContext({ createContext: () => asCtx(c) });
    await shared.prepare();
    expect(c.resume).toHaveBeenCalled();
    expect(c.state).toBe("running");
  });

  it("prepare 는 컨텍스트가 없어도 예외 없이 끝난다", async () => {
    const shared = createSharedAudioContext({ createContext: () => null });
    await expect(shared.prepare()).resolves.toBeUndefined();
  });
});
