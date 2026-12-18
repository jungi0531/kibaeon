import { describe, expect, it } from "vitest";
import { SYNTH_PACK_IDS, SYNTH_PRESETS, type SynthPreset } from "./synth-presets";
import { renderVoice } from "./synth-render";
import { varyVoice, voiceOf } from "./synth-variation";
import { bandEnergyRatio, peakOf, rmsDb } from "./spectrum";

const SR = 48_000;
const presets = SYNTH_PACK_IDS.map((id) => SYNTH_PRESETS[id]);
const longestLayer = (p: SynthPreset) => Math.max(...[...p.tones, ...p.noises].map((l) => l.decaySec));

describe("합성 타건음 프리셋(데이터)", () => {
  it("구름·나무·물방울·조약돌·연필 5종이 이 순서로 있다", () => {
    expect(SYNTH_PACK_IDS).toEqual(["cloud", "wood", "water", "pebble", "pencil"]);
    expect(presets.map((p) => p.label)).toEqual(["구름", "나무", "물방울", "조약돌", "연필"]);
    for (const id of SYNTH_PACK_IDS) expect(SYNTH_PRESETS[id].id).toBe(id);
  });

  it("길이: 구름 ~65ms · 나무 ~75ms · 물방울 ~82ms · 조약돌 ~68ms · 연필 ~72ms (모두 45~95ms)", () => {
    const ms = presets.map((p) => Math.round(p.durationSec * 1000));
    expect(ms).toEqual([65, 75, 82, 68, 72]);
    for (const m of ms) {
      expect(m).toBeGreaterThanOrEqual(45);
      expect(m).toBeLessThanOrEqual(95);
    }
    for (const p of presets) expect(longestLayer(p)).toBeLessThanOrEqual(p.durationSec);
  });

  it("구름: 165→72Hz 저음 바디(38ms 스윕·4ms 어택·62ms 감쇠·로우패스 480) + 로우패스 520 댐핑 노이즈 28ms", () => {
    const { tones, noises } = SYNTH_PRESETS.cloud;
    expect(tones[0]).toMatchObject({ startHz: 165, endHz: 72, sweepSec: 0.038, attackSec: 0.004, decaySec: 0.062, lowpassHz: 480 });
    expect(noises[0]).toMatchObject({ filter: "lowpass", hz: 520, decaySec: 0.028 });
  });

  it("나무: 410→360Hz 기음(68ms) + 약 2.75배 배음(26ms) + 밴드패스 900Hz Q1.8 탭(10ms) + 마스터 로우패스 2200", () => {
    const { tones, noises, masterLowpassHz } = SYNTH_PRESETS.wood;
    expect(tones[0]).toMatchObject({ startHz: 410, endHz: 360, decaySec: 0.068 });
    expect(tones[1].endHz / 370).toBeCloseTo(2.75, 1);
    expect(tones[1].decaySec).toBe(0.026);
    expect(noises[0]).toMatchObject({ filter: "bandpass", hz: 900, q: 1.8, decaySec: 0.01 });
    expect(masterLowpassHz).toBe(2200);
  });

  it("물방울: 520→1080Hz 상향 글라이드(58ms·3ms 어택·78ms 감쇠) + 밴드패스 1100Hz 물결(18ms) + 로우패스 2400 + 음계 변주", () => {
    const p = SYNTH_PRESETS.water;
    expect(p.tones[0]).toMatchObject({ startHz: 520, endHz: 1080, sweepSec: 0.058, attackSec: 0.003, decaySec: 0.078 });
    expect(p.tones[0].endHz).toBeGreaterThan(p.tones[0].startHz);
    expect(p.noises[0]).toMatchObject({ filter: "bandpass", hz: 1100, decaySec: 0.018 });
    expect(p.masterLowpassHz).toBe(2400);
    expect(p.variation.scale?.length ?? 0).toBeGreaterThan(1);
  });

  it("조약돌: 245→115Hz 하우징(58ms·로우패스 650) + 820Hz 공명(22ms) + 920Hz Q2.2 키캡 + 1750Hz 스템(7ms) + 로우패스 2800", () => {
    const { tones, noises, masterLowpassHz } = SYNTH_PRESETS.pebble;
    expect(tones[0]).toMatchObject({ startHz: 245, endHz: 115, sweepSec: 0.058, lowpassHz: 650 });
    expect(tones[1]).toMatchObject({ startHz: 820, endHz: 820, decaySec: 0.022 });
    expect(noises.find((n) => n.hz === 920)).toMatchObject({ filter: "bandpass", q: 2.2 });
    expect(noises.find((n) => n.hz === 1750)).toMatchObject({ filter: "bandpass", decaySec: 0.007 });
    expect(masterLowpassHz).toBe(2800);
  });

  it("연필: 800~2200Hz 밴드패스 흑연 노이즈(5~8ms 어택) + 500Hz 아래 종이 마찰 바디 + 50~85ms + 피치 변주용 작은 톡", () => {
    const p = SYNTH_PRESETS.pencil;
    expect(p.durationSec).toBeGreaterThanOrEqual(0.05);
    expect(p.durationSec).toBeLessThanOrEqual(0.085);
    const graphite = p.noises.filter((n) => n.filter === "bandpass" && n.hz >= 800 && n.hz <= 2200);
    expect(graphite.length).toBeGreaterThanOrEqual(1);
    for (const n of graphite) {
      expect(n.attackSec).toBeGreaterThanOrEqual(0.005);
      expect(n.attackSec).toBeLessThanOrEqual(0.008);
    }
    // 2.5kHz 위로 가는 노이즈 레이어가 없다(치찰음 억제)
    for (const n of p.noises) expect(n.hz).toBeLessThan(2500);
    // 종이 마찰 바디: 500Hz 아래 중저역 노이즈
    expect(p.noises.some((n) => n.hz < 500)).toBe(true);
    // 피치 변주가 실제로 들리도록 음 레이어가 하나 이상, 주 노이즈보다 작게
    expect(p.tones.length).toBeGreaterThanOrEqual(1);
    for (const t of p.tones) expect(t.level).toBeLessThan(Math.max(...graphite.map((n) => n.level)));
    expect(p.masterLowpassHz).toBeLessThanOrEqual(3000);
  });

  it("변주 폭: 피치 ±2.5~4%, 컷오프 ±8%, 게인 ±5%", () => {
    for (const p of presets) {
      expect(p.variation.pitch).toBeGreaterThanOrEqual(0.025);
      expect(p.variation.pitch).toBeLessThanOrEqual(0.04);
      expect(p.variation.cutoff).toBe(0.08);
      expect(p.variation.gain).toBe(0.05);
    }
  });

  it("엔벨로프·주파수 값이 모두 양수이고 나이퀴스트 아래", () => {
    for (const p of presets) {
      for (const t of p.tones) {
        expect(t.attackSec).toBeGreaterThan(0);
        expect(t.attackSec).toBeLessThan(t.decaySec);
        expect(t.level).toBeGreaterThan(0);
        expect(Math.max(t.startHz, t.endHz)).toBeLessThan(SR / 2);
      }
      for (const n of p.noises) {
        expect(n.attackSec).toBeGreaterThan(0);
        expect(n.attackSec).toBeLessThan(n.decaySec);
        // 유지 구간이 있으면 감쇠할 시간이 남아야 한다
        expect(n.attackSec + (n.holdSec ?? 0)).toBeLessThan(n.decaySec * 0.6);
        expect(n.level).toBeGreaterThan(0);
      }
    }
  });
});

describe("합성 타건음 음향 검증(오프라인 렌더, 볼륨 1)", () => {
  /** 2.5~5kHz(귀 피로 대역) 비중 상한 */
  const HARSH_LIMIT: Record<string, number> = { cloud: 0.05, wood: 0.1, water: 0.1, pebble: 0.18, pencil: 0.18 };

  for (const preset of presets) {
    describe(preset.label, () => {
      const out = renderVoice(voiceOf(preset), { sampleRate: SR, seed: 7 });
      const active = out.subarray(0, Math.round(preset.durationSec * SR));

      it("피크 0.65~0.85(-3.7 ~ -1.4 dBFS), 클리핑 없음", () => {
        const peak = peakOf(out);
        expect(peak).toBeGreaterThanOrEqual(0.65);
        expect(peak).toBeLessThanOrEqual(0.85);
      });

      it("활성 구간 RMS -18 ~ -14 dBFS, 300ms 환산 -25 ~ -20 dBFS (레트로 WAV 와 체감 음량 맞춤)", () => {
        const active_ = rmsDb(active);
        expect(active_).toBeGreaterThanOrEqual(-18);
        expect(active_).toBeLessThanOrEqual(-14);
        const per300 = rmsDb(active, 0.3 * SR);
        expect(per300).toBeGreaterThanOrEqual(-25);
        expect(per300).toBeLessThanOrEqual(-20);
      });

      it(`2.5~5kHz 비중 < ${Math.round(HARSH_LIMIT[preset.id] * 100)}%`, () => {
        expect(bandEnergyRatio(out, SR, 2500, 5000)).toBeLessThan(HARSH_LIMIT[preset.id]);
      });

      it("소리가 길이 안에 끝난다(꼬리 에너지 거의 없음)", () => {
        const tail = out.subarray(Math.round(preset.durationSec * SR));
        expect(peakOf(tail)).toBeLessThan(0.01);
      });

      it("변주 극단값(최소·최대)에서도 피크 0.6~0.9, 클리핑 없음", () => {
        for (const r of [0, 0.9999]) {
          const peak = peakOf(renderVoice(varyVoice(preset, () => r), { sampleRate: SR, seed: 3 }));
          expect(peak).toBeGreaterThan(0.6);
          expect(peak).toBeLessThan(0.9);
        }
      });
    });
  }
});

describe("연필 음색 검증(오프라인 렌더)", () => {
  const p = SYNTH_PRESETS.pencil;
  const out = renderVoice(voiceOf(p), { sampleRate: SR, seed: 7 });

  it("에너지가 800~2200Hz(흑연이 긋는 대역)에 가장 많이 모인다", () => {
    const graphite = bandEnergyRatio(out, SR, 800, 2200);
    expect(graphite).toBeGreaterThan(0.4);
    expect(graphite).toBeGreaterThan(bandEnergyRatio(out, SR, 0, 800));
    expect(graphite).toBeGreaterThan(bandEnergyRatio(out, SR, 2200, SR / 2));
  });

  it("중저역(150~500Hz) 마찰 바디가 은은하게 있다(5~30%)", () => {
    const body = bandEnergyRatio(out, SR, 150, 500);
    expect(body).toBeGreaterThan(0.05);
    expect(body).toBeLessThan(0.3);
  });

  it("부드러운 어택: 처음 2ms 는 최고점의 절반보다 작다", () => {
    expect(peakOf(out.subarray(0, Math.round(0.002 * SR)))).toBeLessThan(peakOf(out) * 0.5);
  });

  it("노이즈 결이 달라도(매 타건 다른 시드) 피크 0.55~0.85, 클리핑 없음", () => {
    for (const seed of [1, 2, 3, 11, 42]) {
      const peak = peakOf(renderVoice(voiceOf(p), { sampleRate: SR, seed }));
      expect(peak).toBeGreaterThanOrEqual(0.55);
      expect(peak).toBeLessThanOrEqual(0.85);
    }
  });
});
