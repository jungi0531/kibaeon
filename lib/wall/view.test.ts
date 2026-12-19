import { describe, expect, it } from "vitest";
import {
  IMMINENT_AT,
  IMMINENT_TICKS,
  PARTICLE_POOL_SIZE,
  imminentTicksCrossed,
  isImminent,
  leanDirection,
  particleVectors,
  perspectiveFor,
  timingLabel,
  wallTransform,
} from "./view";

describe("원근(벽이 다가옴)", () => {
  it("멀리서 작게 시작해 가까울수록 빨리 커진다(비선형), 끝은 1", () => {
    const far = perspectiveFor(0, false);
    const mid = perspectiveFor(0.5, false);
    const near = perspectiveFor(1, false);
    expect(far.scale).toBeLessThan(mid.scale);
    expect(near.scale).toBe(1);
    // 뒤 절반에서 더 많이 커진다
    expect(near.scale - mid.scale).toBeGreaterThan(mid.scale - far.scale);
  });
  it("처음에도 글자를 읽을 수 있게 너무 작아지지 않는다", () => {
    expect(perspectiveFor(0, false).scale).toBeGreaterThanOrEqual(0.6);
  });
  it("범위 밖 진행도는 잘라 쓴다", () => {
    expect(perspectiveFor(-1, false)).toEqual(perspectiveFor(0, false));
    expect(perspectiveFor(3, false)).toEqual(perspectiveFor(1, false));
  });
  it("동작 줄이기: 크기 변화 없이 위치만", () => {
    expect(perspectiveFor(0, true).scale).toBe(1);
    expect(perspectiveFor(0.7, true).scale).toBe(1);
    expect(perspectiveFor(0.7, true).y).toBeGreaterThan(perspectiveFor(0, true).y);
  });
  it("transform 문자열은 translate3d + scale 만 쓴다", () => {
    const t = wallTransform(perspectiveFor(0.5, false), 200);
    expect(t).toMatch(/^translate3d\(-50%, -?\d+(\.\d+)?px, 0\) scale\(\d(\.\d+)?\)$/);
  });
});

describe("임박 압박", () => {
  it("진행도 75%부터 임박", () => {
    expect(IMMINENT_AT).toBe(0.75);
    expect(isImminent(0.74)).toBe(false);
    expect(isImminent(0.75)).toBe(true);
  });
  it("똑딱은 최대 2번: 지점을 넘는 프레임에서만", () => {
    expect(IMMINENT_TICKS).toHaveLength(2);
    expect(imminentTicksCrossed(0.7, 0.74)).toBe(0);
    expect(imminentTicksCrossed(0.74, 0.76)).toBe(1);
    expect(imminentTicksCrossed(0.76, 0.8)).toBe(0);
    expect(imminentTicksCrossed(0.7, 0.99)).toBe(2);
  });
  it("뒤로 가는 진행도(새 벽)는 소리 없음", () => {
    expect(imminentTicksCrossed(0.9, 0)).toBe(0);
  });
});

describe("캐릭터 기울기", () => {
  it("조준이 없으면 가운데", () => {
    expect(leanDirection(null, 2)).toBe(0);
  });
  it("2지선다: 왼쪽 문 -1, 오른쪽 문 1", () => {
    expect(leanDirection(0, 2)).toBe(-1);
    expect(leanDirection(1, 2)).toBe(1);
  });
  it("3지선다: 가운데 문은 0", () => {
    expect(leanDirection(0, 3)).toBe(-1);
    expect(leanDirection(1, 3)).toBe(0);
    expect(leanDirection(2, 3)).toBe(1);
  });
});

describe("종이 조각 파티클(고정 풀)", () => {
  it("풀 크기는 10, 같은 씨앗이면 같은 궤적", () => {
    expect(PARTICLE_POOL_SIZE).toBe(10);
    const a = particleVectors(3);
    expect(a).toHaveLength(10);
    expect(particleVectors(3)).toEqual(a);
    expect(particleVectors(4)).not.toEqual(a);
  });
  it("모두 위쪽 반원으로 흩어지고 거리·회전이 유한하다", () => {
    for (const p of particleVectors(9)) {
      expect(p.dy).toBeLessThan(0);
      expect(Number.isFinite(p.dx) && Number.isFinite(p.rotate)).toBe(true);
      expect(["paper", "dust"]).toContain(p.kind);
    }
  });
});

describe("타이밍 문구", () => {
  it("쾌속·아슬아슬", () => {
    expect(timingLabel("fast")).toBe("쾌속");
    expect(timingLabel("close")).toBe("아슬아슬");
    expect(timingLabel(null)).toBe("");
  });
});
