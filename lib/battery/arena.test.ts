import { describe, expect, it } from "vitest";
import {
  APPROACH_CAP,
  IMPACT_T,
  approachT,
  arenaLayout,
  facingOf,
  isMeasuredSize,
  knockbackPx,
  lerpPoint,
  pointOfTarget,
  toPixels,
  viewportFor,
  type ArenaLayout,
} from "./arena";

describe("아레나 좌표(arenaLayout)", () => {
  it("모바일 4인(상대 3명): 상대 (18,27)(50,27)(82,27), 배터리 (33,57)(67,57), 나 (50,84), 캐릭터 36~44px", () => {
    const l = arenaLayout(3, "mobile");
    expect(l.opponents).toEqual([
      { x: 18, y: 27 },
      { x: 50, y: 27 },
      { x: 82, y: 27 },
    ]);
    expect(l.slots).toEqual([
      { x: 33, y: 57 },
      { x: 67, y: 57 },
    ]);
    expect(l.me).toEqual({ x: 50, y: 84 });
    expect(l.actorSize).toBeGreaterThanOrEqual(36);
    expect(l.actorSize).toBeLessThanOrEqual(44);
  });

  it("2~3인: 상대를 위쪽 가로줄에 균등 배치", () => {
    expect(arenaLayout(1, "mobile").opponents).toEqual([{ x: 50, y: 27 }]);
    expect(arenaLayout(2, "mobile").opponents).toEqual([
      { x: 30, y: 27 },
      { x: 70, y: 27 },
    ]);
  });

  it("관전(나 없이 4명)도 위쪽 줄에 균등, 범위 밖 인원은 0..4 로 자른다", () => {
    expect(arenaLayout(4, "mobile").opponents.map((p) => p.x)).toEqual([14, 38, 62, 86]);
    expect(arenaLayout(9, "mobile").opponents).toHaveLength(4);
    expect(arenaLayout(-1, "mobile").opponents).toEqual([]);
  });

  it("데스크톱은 기존 좌표 그대로(상대 y 18, 배터리 y 52)에 캐릭터만 크게", () => {
    const d = arenaLayout(3, "desktop");
    expect(d.opponents).toEqual([
      { x: 18, y: 18 },
      { x: 50, y: 18 },
      { x: 82, y: 18 },
    ]);
    expect(d.slots).toEqual([
      { x: 33, y: 52 },
      { x: 67, y: 52 },
    ]);
    expect(d.me).toEqual({ x: 50, y: 84 });
    expect(d.actorSize).toBeGreaterThanOrEqual(72);
  });

  it("모바일은 상대 줄이 데스크톱보다 아래(라벨이 위로 올라갈 자리), 배터리는 상대 줄과 나 사이", () => {
    for (const n of [1, 2, 3, 4]) {
      const m = arenaLayout(n, "mobile");
      const d = arenaLayout(n, "desktop");
      expect(m.opponents.map((p) => p.x)).toEqual(d.opponents.map((p) => p.x));
      for (const p of m.opponents) {
        expect(p.y).toBeGreaterThan(d.opponents[0].y);
        expect(p.y).toBeLessThan(m.slots[0].y);
      }
      expect(m.slots[0].y).toBeLessThan(m.me.y);
    }
  });

  it("모든 좌표는 0..100 안", () => {
    for (const [n, v] of [0, 1, 2, 3, 4].flatMap((k) => [[k, "mobile"], [k, "desktop"]] as const)) {
      const l = arenaLayout(n, v);
      for (const p of [l.me, ...l.opponents, ...l.slots]) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(100);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe("입력 중 전진 캡(approachT)", () => {
  it("68% 캡: 진행률 0..1 → 0..0.68, 범위 밖은 자른다", () => {
    expect(APPROACH_CAP).toBe(0.68);
    expect(approachT(0)).toBe(0);
    expect(approachT(0.5)).toBeCloseTo(0.34);
    expect(approachT(1)).toBe(0.68);
    expect(approachT(1.5)).toBe(0.68);
    expect(approachT(-1)).toBe(0);
    expect(approachT(Number.NaN)).toBe(0);
  });
  it("돌진 임팩트 지점은 언제나 캡보다 멀다(바닥은 배터리 위치 그대로)", () => {
    expect(IMPACT_T.floor).toBe(1);
    expect(IMPACT_T.attack).toBeGreaterThan(APPROACH_CAP);
    expect(IMPACT_T.attack).toBeLessThanOrEqual(1);
  });
});

describe("보간·픽셀·방향", () => {
  it("lerpPoint: t=0 집, t=1 목표, 중간은 비율대로", () => {
    const a = { x: 50, y: 84 };
    const b = { x: 18, y: 18 };
    expect(lerpPoint(a, b, 0)).toEqual(a);
    expect(lerpPoint(a, b, 1)).toEqual(b);
    expect(lerpPoint(a, b, 0.5)).toEqual({ x: 34, y: 51 });
  });
  it("toPixels: 컨테이너 크기(W,H)에 비례, 크기 0 이면 0", () => {
    expect(toPixels({ x: 50, y: 84 }, { width: 390, height: 224 })).toEqual({ x: 195, y: 188.16 });
    expect(toPixels({ x: 50, y: 50 }, { width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
  it("facingOf: 목표가 왼쪽이면 -1, 아니면 1", () => {
    expect(facingOf({ x: 50, y: 84 }, { x: 18, y: 18 })).toBe(-1);
    expect(facingOf({ x: 50, y: 84 }, { x: 82, y: 18 })).toBe(1);
    expect(facingOf({ x: 50, y: 84 }, { x: 50, y: 18 })).toBe(1);
  });
  it("knockbackPx: 공격자 반대쪽으로 거리만큼(픽셀), 같은 자리면 0", () => {
    const size = { width: 400, height: 200 };
    const v = knockbackPx({ x: 50, y: 84 }, { x: 50, y: 18 }, size, 8);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo(8); // 아래에 있는 나는 위의 공격자 반대쪽(아래)으로
    expect(knockbackPx({ x: 50, y: 50 }, { x: 50, y: 50 }, size, 8)).toEqual({ x: 0, y: 0 });
  });
});

describe("목표 좌표(pointOfTarget)", () => {
  const l: ArenaLayout = arenaLayout(3, "mobile");
  const seats = { me: "me-1", opponents: ["o1", "o2", "o3"] };
  it("공격 목표: 상대 좌석, 나를 노리면 내 좌석", () => {
    expect(pointOfTarget(l, seats, { kind: "attack", targetId: "o2" })).toEqual({ x: 50, y: 27 });
    expect(pointOfTarget(l, seats, { kind: "attack", targetId: "me-1" })).toEqual({ x: 50, y: 84 });
  });
  it("바닥 목표: 슬롯 좌표, 모르는 사람·목표 없음은 null", () => {
    expect(pointOfTarget(l, seats, { kind: "floor", slotId: 1, spawnId: 3 })).toEqual({ x: 67, y: 57 });
    expect(pointOfTarget(l, seats, { kind: "attack", targetId: "zz" })).toBeNull();
    expect(pointOfTarget(l, seats, null)).toBeNull();
  });
  it("관전(나 없음): 내 좌석이 없으므로 null", () => {
    expect(pointOfTarget(l, { me: null, opponents: ["o1"] }, { kind: "attack", targetId: "me-1" })).toBeNull();
  });
});

describe("무대 크기 → 배치 종류(viewportFor)", () => {
  it("무대 가로 640px 이상이면 데스크톱 배치", () => {
    expect(viewportFor(366)).toBe("mobile");
    expect(viewportFor(639)).toBe("mobile");
    expect(viewportFor(640)).toBe("desktop");
    expect(viewportFor(0)).toBe("mobile");
  });
});

describe("측정 크기 검사(isMeasuredSize)", () => {
  it("가로·세로가 모두 양수일 때만 쓸 수 있는 크기", () => {
    expect(isMeasuredSize({ width: 366, height: 244 })).toBe(true);
    expect(isMeasuredSize({ width: 1, height: 1 })).toBe(true);
  });
  it("0×0·한쪽만 0·음수·NaN·무한대는 무시(숨김 탭·display:none 측정 방어)", () => {
    expect(isMeasuredSize({ width: 0, height: 0 })).toBe(false);
    expect(isMeasuredSize({ width: 366, height: 0 })).toBe(false);
    expect(isMeasuredSize({ width: 0, height: 244 })).toBe(false);
    expect(isMeasuredSize({ width: -5, height: 244 })).toBe(false);
    expect(isMeasuredSize({ width: Number.NaN, height: 244 })).toBe(false);
    expect(isMeasuredSize({ width: Number.POSITIVE_INFINITY, height: 244 })).toBe(false);
  });
});
