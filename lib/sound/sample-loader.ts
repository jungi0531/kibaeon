/**
 * 원샷 샘플 로더: 여러 WAV 를 병렬로 받아(fetch) 디코딩해 두고 캐시한다.
 * - 받는 중에 여러 번 불러도 한 번만 받는다(중복 fetch 방지).
 * - 받은 바이트는 따로 보관해, 디코딩만 실패했으면 다시 받지 않고 다시 디코딩한다.
 * - 실패(네트워크·디코딩·미지원)해도 예외 없이 끝나고, 다음 load 때 다시 시도한다.
 * - 디코딩한 AudioBuffer 는 컨텍스트에 묶이지 않아 컨텍스트가 바뀌어도 그대로 쓴다.
 */

export type FetchBytes = (url: string) => Promise<ArrayBuffer>;

export interface SampleLoader {
  /** 모두 디코딩됐으면 버퍼 목록, 아니면 null */
  buffers: () => readonly AudioBuffer[] | null;
  /** 받기·디코딩. 이미 있으면 바로 끝난다. 실패해도 거부하지 않는다 */
  load: (ctx: AudioContext) => Promise<void>;
}

export const browserFetchBytes: FetchBytes = (url) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.arrayBuffer();
  });

const decodeAll = (ctx: AudioContext, bytes: readonly ArrayBuffer[]): Promise<AudioBuffer[]> => {
  if (typeof ctx.decodeAudioData !== "function") return Promise.reject(new Error("decodeAudioData 미지원"));
  // decodeAudioData 가 버퍼를 가져가므로 복사본을 넘긴다
  return Promise.all(bytes.map((b) => ctx.decodeAudioData(b.slice(0))));
};

export const createSampleLoader = (urls: readonly string[], fetchBytes: FetchBytes): SampleLoader => {
  let bytes: ArrayBuffer[] | null = null;
  let decoded: AudioBuffer[] | null = null;
  let inflight: Promise<void> | null = null;

  const fetchAll = async (): Promise<ArrayBuffer[]> => {
    bytes ??= await Promise.all(urls.map((url) => fetchBytes(url)));
    return bytes;
  };

  const run = async (ctx: AudioContext): Promise<void> => {
    try {
      decoded = await decodeAll(ctx, await fetchAll());
    } catch (error: unknown) {
      console.warn("사운드 샘플을 준비하지 못했어요:", error);
    } finally {
      inflight = null;
    }
  };

  return {
    buffers: () => decoded,
    load: (ctx) => {
      if (decoded || urls.length === 0) return Promise.resolve();
      inflight ??= run(ctx);
      return inflight;
    },
  };
};
