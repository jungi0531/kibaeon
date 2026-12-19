/**
 * 공유 AudioContext 매니저. 샘플 타건음 팩(구름·나무·물방울·조약돌·연필)과 그 합성 폴백이 컨텍스트 하나를 함께 쓴다.
 * 카운트다운·퀴즈 효과음도 고른 팩의 context() 로 같은 컨텍스트에 예약한다.
 * - context(): 처음 부를 때 만든다(lazy). 닫혔으면 새로 만든다. 만들기에 실패하면 null(다음에 다시 시도).
 * - unlock(): 잠든(suspended / 사파리 interrupted) 컨텍스트를 깨운다. 아직 없으면 만들지 않는다.
 * - prepare(): 사용자 제스처 안에서 만들고 깨운 뒤 끝난다.
 * - 잠들어 있는 동안에는 부를 때마다 resume() 을 새로 부른다(진행 중인 옛 시도를 캐시해 돌려주지 않는다).
 *   크롬·사파리는 제스처 없이 부른 resume() 을 거부하지 않고 영원히 pending 으로 둔다(페이지 로드 때 pageshow·focus 등).
 *   그 시도를 재사용하면 이후 실제 클릭에서도 resume 이 다시 불리지 않아 영원히 잠든다. 그래서 매번 현재 제스처로 다시 깨운다.
 *   resume() 은 여러 번 불러도 안전하고, 깨어난(running) 뒤에는 부르지 않는다.
 * - prepare() 는 이번에 새로 부른 resume 이 끝나면(성공·거부) 끝난다. 영원히 pending 인 옛 시도에 묶이지 않는다.
 * - resume 이 거부되면 새 컨텍스트로 바꾸고 옛 것은 닫는다. 단 그 시도가 그 컨텍스트의 가장 최근 시도이고,
 *   컨텍스트가 아직 current 이며 깨어나지 않았을 때만. 옛(stale) 시도가 늦게 거부돼도 새 컨텍스트를 닫거나 비우지 않는다.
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
  /** 컨텍스트마다 가장 최근 resume 시도 번호. 이보다 옛 시도의 거부는 무시한다 */
  const latestAttempt = new WeakMap<AudioContext, number>();
  let attempts = 0;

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

  /** 거부된 시도: 그 컨텍스트의 최신 시도이고 아직 current·잠듦일 때만 버리고 다음에 새로 만든다 */
  const discardIfLatest = (ctx: AudioContext, id: number): void => {
    if (latestAttempt.get(ctx) !== id || ctx !== current || stateOf(ctx) === "running") return;
    current = null;
    closeQuietly(ctx);
  };

  /** 깨운다. 잠들어 있으면 부를 때마다 resume 을 새로 부르고, 이번 시도가 끝나면(성공·거부) 끝난다 */
  const wake = (ctx: AudioContext): Promise<void> => {
    if (!isAsleep(ctx)) return Promise.resolve();
    const id = ++attempts;
    latestAttempt.set(ctx, id);
    let attempt: Promise<void>;
    try {
      attempt = Promise.resolve(ctx.resume());
    } catch (error) {
      attempt = Promise.reject(error);
    }
    return attempt.catch(() => discardIfLatest(ctx, id));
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
