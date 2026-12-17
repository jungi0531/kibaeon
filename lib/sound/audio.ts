import type { SoundPack } from "./types";

/**
 * Web Audio 기반 샘플 재생 (옛 utils/sound.ts 방식 이식).
 * - 페이지가 열리면(preload) 소리 파일을 받아 둔다. 파일 받기에는 사용자 동작이 필요 없다.
 * - AudioContext 만들기와 디코딩도 사용자 동작 없이 할 수 있다. 동작 전에 만든 컨텍스트는 suspended 상태다.
 * - 누를 때(play): 컨텍스트를 resume 하고, 버퍼가 준비됐으면 같은 처리 안에서 바로 재생한다.
 *   suspended 중에 start 한 소리는 컨텍스트가 깨어나면 난다.
 * - 아주 빨리 눌러 아직 디코딩 전이면, 디코딩이 끝나는 대로 그 누름을 재생한다(늦게라도 들리게).
 * - 버퍼를 한 번 디코딩해 두고, 재생마다 새 BufferSource + GainNode 를 만든다.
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

const browserDeps = (): AudioDeps => ({
  createContext: () => {
    if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return null;
    return new window.AudioContext();
  },
  fetchBytes: (url) => fetch(url).then((res) => res.arrayBuffer()),
  createAudio: (url) => {
    if (typeof window === "undefined" || typeof window.Audio === "undefined") return null;
    const a = new window.Audio(url);
    a.preload = "auto";
    return a;
  },
});

export const createSamplePack = (options: { id: string; label: string; url: string }, deps: AudioDeps = browserDeps()): SoundPack => {
  const now = deps.now ?? (() => Date.now());
  let context: AudioContext | null = null;
  let contextTried = false;
  let bytes: ArrayBuffer | null = null;
  let fetching: Promise<void> | null = null;
  let buffer: AudioBuffer | null = null;
  let decoding: Promise<void> | null = null;
  let fallback: HTMLAudioElement | null = null;
  /** 버퍼가 준비되기 전에 누른 소리 */
  let pending: { volume: number; at: number } | null = null;

  const getContext = (): AudioContext | null => {
    if (!contextTried) {
      contextTried = true;
      try {
        context = deps.createContext();
      } catch {
        context = null;
      }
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
    source.connect(gain).connect(ctx.destination);
    source.start(0);
  };

  const playFallback = (volume: number) => {
    fallback ??= deps.createAudio?.(options.url) ?? null;
    if (!fallback) return;
    try {
      const a = fallback.cloneNode(true) as HTMLAudioElement;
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
          if (now() - p.at <= LATE_PLAY_MS) start(ctx, p.volume);
        }
      })
      .catch((error: unknown) => {
        decoding = null;
        console.warn("사운드를 준비하지 못했어요:", error);
      });
    return decoding;
  };

  /** 페이지가 열릴 때: 받아서 디코딩까지 미리 해 둔다 */
  const preload = async (): Promise<void> => {
    fallback ??= deps.createAudio?.(options.url) ?? null;
    if (fallback) fallback.preload = "auto";
    await decode();
  };

  return {
    id: options.id,
    label: options.label,
    preload,
    prepare: async () => {
      const ctx = getContext();
      if (ctx && ctx.state === "suspended") void ctx.resume();
      await decode();
    },
    play: (volume) => {
      const ctx = getContext();
      if (!ctx) {
        playFallback(volume);
        return;
      }
      if (ctx.state === "suspended") void ctx.resume();
      if (buffer) {
        start(ctx, volume);
        return;
      }
      pending = { volume, at: now() };
      void decode();
    },
  };
};
