/**
 * 마스터 버스: 모든 Web Audio 효과음·타건음이 모이는 마지막 단.
 *   헤드룸 게인 → 리미터(DynamicsCompressor) → destination
 * - 빠른 연타(초당 15타)로 보이스가 겹쳐도 0dBFS 를 넘겨 찢어지지 않게 한다.
 * - 컨텍스트마다 한 번만 만든다(WeakMap). 컨텍스트가 바뀌면 새로 만든다.
 * - 컴프레서가 없으면 헤드룸 게인 → destination, 게인도 없으면 destination 그대로(테스트·구형 브라우저).
 */

export const MASTER_BUS = {
  /** 리미터 앞에서 미리 내려 두는 양(약 -1.9dB) */
  headroom: 0.8,
  thresholdDb: -3,
  kneeDb: 6,
  ratio: 16,
  attackSec: 0.002,
  releaseSec: 0.06,
} as const;

const buses = new WeakMap<AudioContext, AudioNode>();

/** 입력 합이 sum 일 때 리미터 앞 최고 레벨(순수 계산) */
export const masterBusPeak = (sum: number): number =>
  Number.isFinite(sum) && sum > 0 ? sum * MASTER_BUS.headroom : 0;

const setParam = (p: AudioParam | undefined, value: number): void => {
  if (p) p.value = value;
};

const makeHeadroom = (ctx: AudioContext): GainNode | null => {
  if (typeof ctx.createGain !== "function") return null;
  try {
    const gain = ctx.createGain();
    setParam(gain.gain, MASTER_BUS.headroom);
    return gain;
  } catch {
    return null;
  }
};

const makeLimiter = (ctx: AudioContext): DynamicsCompressorNode | null => {
  if (typeof ctx.createDynamicsCompressor !== "function") return null;
  try {
    const c = ctx.createDynamicsCompressor();
    setParam(c.threshold, MASTER_BUS.thresholdDb);
    setParam(c.knee, MASTER_BUS.kneeDb);
    setParam(c.ratio, MASTER_BUS.ratio);
    setParam(c.attack, MASTER_BUS.attackSec);
    setParam(c.release, MASTER_BUS.releaseSec);
    c.connect(ctx.destination);
    return c;
  } catch {
    return null;
  }
};

const build = (ctx: AudioContext): AudioNode => {
  const headroom = makeHeadroom(ctx);
  if (!headroom) return ctx.destination;
  const limiter = makeLimiter(ctx);
  try {
    headroom.connect(limiter ?? ctx.destination);
    return headroom;
  } catch {
    return ctx.destination;
  }
};

/** 이 컨텍스트의 마스터 버스 입구. 효과음은 ctx.destination 대신 여기에 잇는다 */
export const masterOutputOf = (ctx: AudioContext): AudioNode => {
  const cached = buses.get(ctx);
  if (cached) return cached;
  const bus = build(ctx);
  buses.set(ctx, bus);
  return bus;
};
