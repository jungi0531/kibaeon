/**
 * 매 타건 미세 변주(순수 함수). 같은 소리가 기계처럼 반복되는 "머신건 효과"를 막는다.
 * - 한 번의 타건 안에서는 모든 음 레이어가 같은 피치 비율, 모든 필터가 같은 컷오프 비율로 움직여 음색은 유지된다.
 * - 난수 순서: (음계가 있으면) 음계 칸 → 피치 → 컷오프 → 게인.
 */
import type { SynthPreset, SynthVoice } from "./synth-presets";

/** 변주 없는 기준 보이스 */
export const voiceOf = (preset: SynthPreset): SynthVoice => ({
  durationSec: preset.durationSec,
  masterGain: preset.masterGain,
  masterLowpassHz: preset.masterLowpassHz,
  tones: preset.tones,
  noises: preset.noises,
});

/** 0~1 로 자른다(NaN 은 가운데) */
const unit = (r: number): number => (Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0.5);

/** 난수 0~1 → 1 ± amount */
const spread = (r: number, amount: number): number => 1 + (2 * unit(r) - 1) * amount;

const pickScale = (scale: readonly number[], r: number): number =>
  scale[Math.min(scale.length - 1, Math.floor(unit(r) * scale.length))] ?? 1;

export const varyVoice = (preset: SynthPreset, random: () => number): SynthVoice => {
  const { scale } = preset.variation;
  const step = scale && scale.length > 0 ? pickScale(scale, random()) : 1;
  const pitch = step * spread(random(), preset.variation.pitch);
  const cutoff = spread(random(), preset.variation.cutoff);
  const gain = spread(random(), preset.variation.gain);
  return {
    durationSec: preset.durationSec,
    masterGain: preset.masterGain * gain,
    masterLowpassHz: preset.masterLowpassHz * cutoff,
    tones: preset.tones.map((t) => ({
      ...t,
      startHz: t.startHz * pitch,
      endHz: t.endHz * pitch,
      ...(t.lowpassHz === undefined ? {} : { lowpassHz: t.lowpassHz * cutoff }),
    })),
    noises: preset.noises.map((n) => ({ ...n, hz: n.hz * cutoff })),
  };
};
