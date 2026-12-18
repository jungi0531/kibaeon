/** 손그림 물결 경로(viewBox 0 0 400 24). seed 마다 결이 조금씩 다르다(같은 seed 면 같은 모양) */
export const wavePath = (seed: number): string => {
  const parts = ["M0 12"];
  for (let i = 0; i < 8; i++) {
    const x = i * 50;
    const wobble = ((((seed * 7 + i * 13) % 5) + 5) % 5) - 2;
    parts.push(`C${x + 12} ${3 + wobble} ${x + 38} ${21 - wobble} ${x + 50} 12`);
  }
  return parts.join(" ");
};

/** 물결 아래를 바닥(y=24)까지 닫은 경로(물 채우기용) */
export const waveFillPath = (seed: number): string => `${wavePath(seed)} L400 24 L0 24 Z`;
