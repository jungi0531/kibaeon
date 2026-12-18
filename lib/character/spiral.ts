/** 아르키메데스 소용돌이 경로(가운데 → 바깥). 어지러운 눈에 쓴다. 소수 한 자리로 고정해 서버·클라이언트가 같은 문자열 */
const STEPS_PER_TURN = 24;

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

export const spiralPath = (cx: number, cy: number, radius: number, turns: number): string => {
  if (!(radius > 0) || !(turns > 0)) return "";
  const steps = Math.max(2, Math.ceil(turns * STEPS_PER_TURN));
  const total = turns * Math.PI * 2;
  const parts = [`M${r1(cx)} ${r1(cy)}`];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const a = t * total;
    parts.push(`L${r1(cx + Math.cos(a) * radius * t)} ${r1(cy + Math.sin(a) * radius * t)}`);
  }
  return parts.join(" ");
};
