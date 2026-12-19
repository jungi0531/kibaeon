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

  describe("제스처 없는 resume 이 영원히 pending 이어도 다음 제스처에서 깨어난다(회귀: 5종 타건음 영구 무음)", () => {
    /** 크롬·사파리: 사용자 제스처 없는 resume() 은 거부되지 않고 영원히 끝나지 않는다 */
    const never = () => new Promise<void>(() => {});

    it("unlock: 첫 resume 이 pending 이면 다음 unlock 때 resume 을 새로 불러 running 으로 깨어난다", async () => {
      const c = fakeContext("suspended");
      c.resumeImpl = never;
      const shared = createSharedAudioContext({ createContext: () => asCtx(c) });
      shared.context();
      shared.unlock(); // 페이지 로드(pageshow·focus): 제스처 없음
      await flush();
      expect(c.state).toBe("suspended");
      c.resumeImpl = async () => {
        c.state = "running";
      };
      shared.unlock(); // 사용자 클릭
      expect(c.resume).toHaveBeenCalledTimes(2);
      await flush();
      expect(c.state).toBe("running");
    });

    it("prepare: 옛 pending 시도에 묶이지 않고 새 resume 이 끝나면 끝난다", async () => {
      const c = fakeContext("suspended");
      c.resumeImpl = never;
      const shared = createSharedAudioContext({ createContext: () => asCtx(c) });
      shared.context();
      shared.unlock();
      c.resumeImpl = async () => {
        c.state = "running";
      };
      let done = false;
      void shared.prepare().then(() => {
        done = true;
      });
      await flush();
      expect(c.resume).toHaveBeenCalledTimes(2);
      expect(done).toBe(true);
      expect(c.state).toBe("running");
    });

    it("prepare: 새 시도가 거부돼도 끝난다(영원히 pending 아님)", async () => {
      const c = fakeContext("suspended");
      c.resumeImpl = never;
      const shared = createSharedAudioContext({ createContext: () => asCtx(c) });
      shared.context();
      shared.unlock();
      c.resumeImpl = async () => {
        throw new Error("denied");
      };
      await expect(shared.prepare()).resolves.toBeUndefined();
    });

    it("같은 제스처 안에서 여러 번 불러도 예외 없이 깨어나고, 깨어난 뒤에는 resume 을 더 부르지 않는다", async () => {
      const c = fakeContext("suspended");
      const shared = createSharedAudioContext({ createContext: () => asCtx(c) });
      shared.context();
      shared.unlock();
      shared.unlock();
      await Promise.all([shared.prepare(), shared.prepare()]);
      expect(c.state).toBe("running");
      const calls = c.resume.mock.calls.length;
      shared.unlock();
      await shared.prepare();
      expect(c.resume).toHaveBeenCalledTimes(calls);
    });

    it("옛(stale) 시도가 나중에 거부돼도 새로 만든 컨텍스트를 닫거나 비우지 않는다", async () => {
      let rejectStale: (e: Error) => void = () => {};
      const first = fakeContext("suspended");
      const fresh = fakeContext("suspended");
      first.resumeImpl = () =>
        new Promise<void>((_, reject) => {
          rejectStale = reject;
        });
      const createContext = vi.fn().mockReturnValueOnce(asCtx(first)).mockReturnValueOnce(asCtx(fresh));
      const shared = createSharedAudioContext({ createContext });
      shared.context();
      shared.unlock(); // 시도 1: pending
      first.resumeImpl = async () => {
        throw new Error("denied");
      };
      shared.unlock(); // 시도 2: 거부 → first 를 버리고 닫는다
      await flush();
      expect(first.close).toHaveBeenCalledTimes(1);
      expect(shared.context()).toBe(fresh);
      await shared.prepare(); // fresh 를 깨운다
      expect(fresh.state).toBe("running");
      rejectStale(new Error("late"));
      await flush();
      expect(fresh.close).not.toHaveBeenCalled();
      expect(shared.context()).toBe(fresh);
      expect(createContext).toHaveBeenCalledTimes(2);
    });

    it("같은 컨텍스트의 옛 시도가 거부돼도, 더 새 시도가 진행 중이면 컨텍스트를 버리지 않는다", async () => {
      let rejectStale: (e: Error) => void = () => {};
      let resolveLatest: () => void = () => {};
      const c = fakeContext("suspended");
      c.resumeImpl = () =>
        new Promise<void>((_, reject) => {
          rejectStale = reject;
        });
      const createContext = vi.fn(() => asCtx(c));
      const shared = createSharedAudioContext({ createContext });
      shared.context();
      shared.unlock(); // 시도 1
      c.resumeImpl = () =>
        new Promise<void>((resolve) => {
          resolveLatest = () => {
            c.state = "running";
            resolve();
          };
        });
      shared.unlock(); // 시도 2(현재 제스처)
      rejectStale(new Error("stale"));
      await flush();
      expect(c.close).not.toHaveBeenCalled();
      expect(shared.context()).toBe(c);
      resolveLatest();
      await flush();
      expect(c.state).toBe("running");
      expect(createContext).toHaveBeenCalledTimes(1);
    });
  });
});
