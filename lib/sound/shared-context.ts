/**
 * 공유 AudioContext 매니저. 샘플 타건음 팩(구름·나무·물방울·조약돌·연필)과 그 합성 폴백이 컨텍스트 하나를 함께 쓴다.
 * 카운트다운·퀴즈 효과음도 고른 팩의 context() 로 같은 컨텍스트에 예약한다.
 * - context(): 처음 부를 때 만든다(lazy). 닫혔으면 새로 만든다. 만들기에 실패하면 null(다음에 다시 시도).
 * - unlock(): 잠든(suspended / 사파리 interrupted) 컨텍스트를 깨운다. 아직 없으면 만들지 않는다.
 * - prepare(): 사용자 제스처 안에서 만들고 깨운 뒤 끝난다.
 * - resume 이 거부되면 새 컨텍스트로 바꾸고 옛 것은 닫는다.
 */

export interface SharedAudioContext {
  context: () => AudioContext | null;
  unlock: () => void;
  prepare: () => Promise<void>;
}

export interface SharedAudioContextDeps {
  createContext: () => AudioContext | null;
}

/** 사파리의 "interrupted" 처럼 표준에 없는 상태도 있어서 문자열로 본다 */
const stateOf = (ctx: AudioContext): string => ctx.state as string;

const isAsleep = (ctx: AudioContext): boolean => stateOf(ctx) !== "running" && stateOf(ctx) !== "closed";

const closeQuietly = (ctx: AudioContext): void => {
  try {
    void Promise.resolve(ctx.close?.()).catch(() => {});
  } catch {
    // 이미 닫힘 — 무시
  }
};

export const browserCreateContext = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
};

export const createSharedAudioContext = (
  deps: SharedAudioContextDeps = { createContext: browserCreateContext },
): SharedAudioContext => {
  let current: AudioContext | null = null;
  let resuming: Promise<void> | null = null;

  const make = (): AudioContext | null => {
    try {
      return deps.createContext();
    } catch {
      return null;
    }
  };

  const context = (): AudioContext | null => {
    if (!current || stateOf(current) === "closed") current = make();
    return current;
  };

  /** 깨운다. 같은 때 여러 번 불러도 resume 은 한 번만 */
  const wake = (ctx: AudioContext): Promise<void> => {
    if (!isAsleep(ctx)) return Promise.resolve();
    if (resuming) return resuming;
    let attempt: Promise<void>;
    try {
      attempt = Promise.resolve(ctx.resume());
    } catch (error) {
      attempt = Promise.reject(error);
    }
    resuming = attempt
      .catch(() => {
        // 거부됨: 이 컨텍스트는 버리고 다음에 새로 만든다
        if (ctx === current && stateOf(ctx) !== "running") {
          current = null;
          closeQuietly(ctx);
        }
      })
      .finally(() => {
        resuming = null;
      });
    return resuming;
  };

  return {
    context,
    unlock: () => {
      if (current && isAsleep(current)) void wake(current);
    },
    prepare: async () => {
      const ctx = context();
      if (ctx) await wake(ctx);
    },
  };
};
