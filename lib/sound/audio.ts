import { masterOutputOf } from "./master-bus";
import type { SoundPack } from "./types";

/**
 * Web Audio 기반 샘플 재생.
 * - 페이지가 열리면(preload) 소리 파일을 받아 디코딩해 둔다. 둘 다 사용자 동작이 필요 없다.
 * - 누를 때(play): 컨텍스트가 running 이 아니면(suspended, 사파리의 interrupted 등) resume 하고,
 *   버퍼가 준비됐으면 같은 처리 안에서 바로 재생한다. suspended 중에 start 한 소리는 깨어나면 난다.
 * - resume 이 실패하거나 컨텍스트가 closed 면 새 AudioContext 를 만들어 이어서 재생한다.
 *   (탭을 오래 두거나, 다른 앱·통화·기기 변경으로 오디오가 끊긴 뒤에도 소리가 다시 나게)
 * - 탭으로 돌아오거나(visibilitychange) 컨텍스트 상태가 바뀌면 다시 깨워 본다.
 * - 아주 빨리 눌러 아직 디코딩 전이면, 디코딩이 끝나는 대로 그 누름을 재생한다.
 * - 재생마다 새 BufferSource + GainNode 를 만들고, 동시에 나는 소리 수를 제한한다.
 * - 출력은 마스터 버스(헤드룸 + 리미터, master-bus)로 보낸다.
 * - Web Audio 가 없으면 미리 받아 둔 <audio> 로 재생한다.
 * - SSR 에서는 아무것도 하지 않는다.
 */

export interface AudioDeps {
  createContext: () => AudioContext | null;
  fetchBytes: (url: string) => Promise<ArrayBuffer>;
  createAudio?: (url: string) => HTMLAudioElement | null;
  now?: () => number;
}

/** 늦게 준비된 소리를 재생해 줄 최대 지연 */
export const LATE_PLAY_MS = 1500;
/** 동시에 울릴 수 있는 소리 수. 넘으면 가장 오래된 소리를 멈춘다 */
export const MAX_VOICES = 12;
/** 잠든 컨텍스트를 깨우기를 기다려 보는 시간. 이 안에 안 깨면 HTMLAudio 로 낸다 */
export const RESUME_WAIT_MS = 80;

const browserDeps = (): AudioDeps => ({
  createContext: () => {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return Ctor ? new Ctor() : null;
  },
  fetchBytes: (url) => fetch(url).then((res) => res.arrayBuffer()),
  createAudio: (url) => {
    if (typeof window === "undefined" || typeof window.Audio === "undefined") return null;
    const a = new window.Audio(url);
    a.preload = "auto";
    return a;
  },
});

/** 사파리의 "interrupted" 처럼 표준에 없는 상태도 있어서 문자열로 본다 */
const stateOf = (ctx: AudioContext): string => ctx.state as string;

export const createSamplePack = (options: { id: string; label: string; url: string }, deps: AudioDeps = browserDeps()): SoundPack => {
  const now = deps.now ?? (() => Date.now());
  let context: AudioContext | null = null;
  let contextTried = false;
  let bytes: ArrayBuffer | null = null;
  let fetching: Promise<void> | null = null;
  let buffer: AudioBuffer | null = null;
  let decoding: Promise<void> | null = null;
  let fallback: HTMLAudioElement | null = null;
  let resuming: Promise<void> | null = null;
  /** 버퍼가 준비되기 전에 누른 소리 */
  let pending: { volume: number; at: number } | null = null;
  const voices: AudioBufferSourceNode[] = [];

  const watch = (ctx: AudioContext) => {
    try {
      ctx.addEventListener?.("statechange", () => {
        // 돌아왔을 때 스스로 깨어날 수 있으면 깨운다(사용자 동작이 필요하면 다음 누름 때 깨운다)
        if (ctx === context && stateOf(ctx) !== "running" && stateOf(ctx) !== "closed") void resume(ctx);
      });
    } catch {
      // 이벤트 미지원 — 무시
    }
  };

  const makeContext = (): AudioContext | null => {
    try {
      const ctx = deps.createContext();
      if (ctx) watch(ctx);
      return ctx;
    } catch {
      return null;
    }
  };

  /** 컨텍스트를 가져온다. 닫혔으면 새로 만든다. */
  const getContext = (): AudioContext | null => {
    if (!contextTried) {
      contextTried = true;
      context = makeContext();
    } else if (context && stateOf(context) === "closed") {
      context = makeContext();
    }
    return context;
  };

  const fetchOnce = (): Promise<void> => {
    fetching ??= deps
      .fetchBytes(options.url)
      .then((data) => {
        bytes = data;
      })
      .catch((error: unknown) => {
        fetching = null;
        console.warn("사운드를 불러오지 못했어요:", error);
      });
    return fetching;
  };

  const start = (ctx: AudioContext, volume: number) => {
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(masterOutputOf(ctx));
    voices.push(source);
    const release = () => {
      const i = voices.indexOf(source);
      if (i >= 0) voices.splice(i, 1);
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // 이미 정리됨
      }
    };
    source.onended = release;
    (source as unknown as { __release?: () => void }).__release = release;
    while (voices.length > MAX_VOICES) {
      const oldest = voices.shift();
      try {
        oldest?.stop();
      } catch {
        // 이미 끝남
      }
      // 잠든 컨텍스트에서는 onended 가 오지 않을 수 있어 직접 정리한다
      (oldest as unknown as { __release?: () => void } | undefined)?.__release?.();
    }
    source.start(0);
  };

  /** running 이 아니면 깨운다. 실패하면 새 컨텍스트로 바꾼다. */
  /** resume 실패로 컨텍스트를 바꿨을 때 다시 낼 소리 */
  let replayOnNewContext: number | null = null;

  const resume = (ctx: AudioContext): Promise<void> => {
    if (stateOf(ctx) === "running" || stateOf(ctx) === "closed") return Promise.resolve();
    let attempt: Promise<void>;
    try {
      attempt = Promise.resolve(ctx.resume());
    } catch (error) {
      attempt = Promise.reject(error);
    }
    let failed = false;
    resuming = attempt
      .catch(() => {
        failed = true;
      })
      .then(() => {
        resuming = null;
        // resume 이 거부됐을 때만 새 컨텍스트로 바꾼다.
        // (사용자 동작 없이 부르면 거부 없이 계속 suspended 일 수 있어, 그때는 다음 누름 때 다시 깨운다)
        if (failed && ctx === context && stateOf(ctx) !== "running") {
          const fresh = makeContext();
          if (fresh) {
            context = fresh;
            if (replayOnNewContext !== null && buffer) {
              const v = replayOnNewContext;
              replayOnNewContext = null;
              if (stateOf(fresh) !== "running") void Promise.resolve().then(() => fresh.resume()).catch(() => {});
              startSafely(fresh, v);
            }
            if (stateOf(ctx) !== "closed") {
              try {
                void ctx.close?.()?.catch?.(() => {});
              } catch {
                // 무시
              }
            }
          }
        }
      });
    return resuming;
  };

  /** HTMLAudio 예비 재생용 작은 풀 */
  const pool: HTMLAudioElement[] = [];
  let poolIndex = 0;
  const POOL_SIZE = 6;

  const playFallback = (volume: number) => {
    fallback ??= deps.createAudio?.(options.url) ?? null;
    if (!fallback) return;
    try {
      if (pool.length < POOL_SIZE) pool.push(pool.length === 0 ? fallback : (fallback.cloneNode(true) as HTMLAudioElement));
      const a = pool[poolIndex % pool.length];
      poolIndex++;
      try {
        a.pause();
        a.currentTime = 0;
      } catch {
        // 무시
      }
      a.volume = Math.min(1, Math.max(0, volume));
      void a.play()?.catch(() => {});
    } catch {
      // 재생 불가 — 조용히 넘어간다
    }
  };

  const decode = (): Promise<void> => {
    const ctx = getContext();
    if (!ctx) return Promise.resolve();
    decoding ??= fetchOnce()
      .then(async () => {
        if (!bytes || buffer) return;
        // decodeAudioData 가 버퍼를 가져가므로 복사본을 넘긴다
        buffer = await ctx.decodeAudioData(bytes.slice(0));
      })
      .then(() => {
        if (pending && buffer) {
          const p = pending;
          pending = null;
          const current = getContext() ?? ctx;
          if (now() - p.at <= LATE_PLAY_MS) startSafely(current, p.volume);
        }
      })
      .catch((error: unknown) => {
        decoding = null;
        console.warn("사운드를 준비하지 못했어요:", error);
      });
    return decoding;
  };

  /** 재생 중 오류가 나도 다음 누름은 계속 나게 한다 */
  const startSafely = (ctx: AudioContext, volume: number) => {
    try {
      start(ctx, volume);
    } catch {
      // 컨텍스트가 막 닫힌 경우 등: 새로 만들어 한 번 더
      try {
        if (stateOf(ctx) === "closed" || ctx === context) {
          const fresh = makeContext();
          if (fresh) {
            context = fresh;
            if (stateOf(fresh) !== "running") void Promise.resolve().then(() => fresh.resume()).catch(() => {});
            start(fresh, volume);
          }
        }
      } catch {
        playFallback(volume);
      }
    }
  };

  /** 페이지가 열릴 때: 받아서 디코딩까지 미리 해 둔다 */
  const preload = async (): Promise<void> => {
    fallback ??= deps.createAudio?.(options.url) ?? null;
    if (fallback) fallback.preload = "auto";
    await decode();
  };

  /** 사용자 동작·탭 복귀 때: 잠든 컨텍스트를 깨운다 */
  const unlock = (): void => {
    const ctx = getContext();
    if (!ctx) return;
    if (stateOf(ctx) !== "running") void resume(ctx);
    if (!buffer) void decode();
  };

  return {
    id: options.id,
    label: options.label,
    preload,
    unlock,
    context: getContext,
    prepare: async () => {
      unlock();
    },
    play: (volume) => {
      const ctx = getContext();
      if (!ctx) {
        playFallback(volume);
        return;
      }
      if (!buffer) {
        pending = { volume, at: now() };
        if (stateOf(ctx) !== "running") void resume(ctx);
        void decode();
        return;
      }
      const state = stateOf(ctx);
      if (state === "running") {
        startSafely(ctx, volume);
        return;
      }
      // 잠들어 있음(suspended / 사파리 interrupted).
      // resume 이 곧 성공하면 그때 Web Audio 로 내고, 깨어나지 않으면 바로 HTMLAudio 로 낸다.
      // 잠든 컨텍스트에 start 해 두면 나중에 깨어날 때 밀린 소리가 한꺼번에 울릴 수 있어 그렇게 하지 않는다.
      replayOnNewContext = null;
      let played = false;
      const viaFallback = () => {
        if (played) return;
        played = true;
        playFallback(volume);
      };
      const viaWebAudio = () => {
        if (played) return;
        const current = getContext();
        if (current && stateOf(current) === "running") {
          played = true;
          startSafely(current, volume);
        }
      };
      const timer = setTimeout(() => {
        viaWebAudio();
        viaFallback();
      }, RESUME_WAIT_MS);
      void resume(ctx).then(() => {
        // resume 이 빨리 끝났으면 결과를 보고 바로 낸다
        const current = getContext();
        if (current && stateOf(current) === "running") {
          clearTimeout(timer);
          viaWebAudio();
        } else if (!resuming) {
          // 깨우지 못했다
          clearTimeout(timer);
          viaFallback();
        }
      });
    },
  };
};
