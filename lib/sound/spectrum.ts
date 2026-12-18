/**
 * 오프라인 음향 측정(순수 함수): 피크·RMS·대역 에너지 비율.
 * 합성 타건음 프리셋을 실제로 렌더해(synth-render) 음량·귀 피로 대역(2.5~5kHz) 비중을 단위 테스트로 검증한다.
 */

export const peakOf = (samples: ArrayLike<number>): number => {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  return peak;
};

/** RMS. windowLength 를 주면 그 길이(샘플 수) 창으로 환산한다(나머지는 무음으로 본다) */
export const rmsOf = (samples: ArrayLike<number>, windowLength = samples.length): number => {
  if (windowLength <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / windowLength);
};

export const toDb = (amplitude: number): number => (amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity);

export const rmsDb = (samples: ArrayLike<number>, windowLength = samples.length): number =>
  toDb(rmsOf(samples, windowLength));

const nextPow2 = (n: number): number => {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
};

/** 제자리 radix-2 FFT (길이는 2의 거듭제곱) */
const fft = (re: Float64Array, im: Float64Array): void => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const cos = Math.cos(step * k);
        const sin = Math.sin(step * k);
        const a = start + k;
        const b = a + size / 2;
        const tr = re[b] * cos - im[b] * sin;
        const ti = re[b] * sin + im[b] * cos;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
};

/** [loHz, hiHz] 대역 에너지 / 전체 에너지 (0~1). 무음이면 0 */
export const bandEnergyRatio = (samples: ArrayLike<number>, sampleRate: number, loHz: number, hiHz: number): number => {
  const n = nextPow2(Math.max(2, samples.length));
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < samples.length; i++) re[i] = samples[i];
  fft(re, im);
  let total = 0;
  let band = 0;
  for (let k = 0; k <= n / 2; k++) {
    const power = re[k] * re[k] + im[k] * im[k];
    const hz = (k * sampleRate) / n;
    total += power;
    if (hz >= loHz && hz <= hiHz) band += power;
  }
  return total > 0 ? band / total : 0;
};
