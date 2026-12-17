import type { SoundPack } from "./types";

/**
 * Web Audio 기반 샘플 재생 (옛 utils/sound.ts 방식 이식).
 * - AudioContext 는 브라우저 정책상 사용자 제스처 이후에 만든다(prepare 또는 첫 play).
 * - 버퍼를 한 번 디코딩해 두고, 재생마다 새 BufferSource + GainNode 를 만든다.
 * - SSR 에서는 아무것도 하지 않는다.
 */
let context: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return null;
  context ??= new window.AudioContext();
  return context;
};

export const createSamplePack = (options: { id: string; label: string; url: string }): SoundPack => {
  let buffer: AudioBuffer | null = null;
  let loading: Promise<void> | null = null;

  const load = (): Promise<void> => {
    const ctx = getAudioContext();
    if (!ctx) return Promise.resolve();
    if (ctx.state === "suspended") void ctx.resume();
    loading ??= fetch(options.url)
      .then((res) => res.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((decoded) => {
        buffer = decoded;
      })
      .catch((error: unknown) => {
        loading = null;
        console.warn("사운드를 불러오지 못했어요:", error);
      });
    return loading;
  };

  return {
    id: options.id,
    label: options.label,
    prepare: load,
    play: (volume) => {
      const ctx = getAudioContext();
      if (!ctx) return;
      if (ctx.state === "suspended") void ctx.resume();
      if (!buffer) {
        void load();
        return;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(ctx.destination);
      source.start(0);
    },
  };
};
