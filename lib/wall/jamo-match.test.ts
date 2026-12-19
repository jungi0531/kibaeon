import { describe, expect, it } from "vitest";
import { matchDoors, resolveAttempt } from "./jamo-match";

describe("matchDoors: 자모 단위 조준", () => {
  const doors = ["금세", "금새"];

  it("빈 입력이면 모든 문이 후보, 진행도 0, 조준 없음", () => {
    const m = matchDoors("", doors);
    expect(m.doors).toEqual([
      { progress: 0, isCandidate: true, complete: false },
      { progress: 0, isCandidate: true, complete: false },
    ]);
    expect(m.aimedIndex).toBeNull();
    expect(m.exactIndex).toBeNull();
    expect(m.dead).toBe(false);
  });

  it("공백만 있으면 빈 입력과 같다", () => {
    expect(matchDoors("   ", doors).aimedIndex).toBeNull();
    expect(matchDoors("   ", doors).dead).toBe(false);
  });

  it("공통 앞부분(금)에서는 둘 다 후보이고 조준하지 않는다", () => {
    const m = matchDoors("금", doors);
    expect(m.doors.every((d) => d.isCandidate)).toBe(true);
    expect(m.aimedIndex).toBeNull();
    // 금 = ㄱㅡㅁ (3) / 금세 = ㄱㅡㅁㅅㅔ (5)
    expect(m.doors[0].progress).toBeCloseTo(3 / 5);
  });

  it("조합 중 받침이 앞 글자에 붙어 있어도(금ㅅ) 자모로 본다", () => {
    const m = matchDoors("금ㅅ", doors);
    expect(m.doors.every((d) => d.isCandidate)).toBe(true);
    expect(m.doors[1].progress).toBeCloseTo(4 / 5);
  });

  it("모음이 갈리는 순간 하나로 좁혀져 aimedIndex 를 준다", () => {
    const m = matchDoors("금새", doors);
    expect(m.aimedIndex).toBe(1);
    expect(m.doors[0]).toEqual({ progress: 0, isCandidate: false, complete: false });
    expect(m.doors[1]).toEqual({ progress: 1, isCandidate: true, complete: true });
    expect(m.exactIndex).toBe(1);
  });

  it("갯 은 개수(ㄱㅐㅅㅜ)를 치는 중으로도 본다(받침이 다음 글자 초성으로 넘어감)", () => {
    const m = matchDoors("갯", ["개수", "갯수"]);
    expect(m.doors.every((d) => d.isCandidate)).toBe(true);
    expect(m.aimedIndex).toBeNull();
  });

  it("어느 문과도 맞지 않으면 dead(벌점 없음, 표시용)", () => {
    const m = matchDoors("감", doors);
    expect(m.dead).toBe(true);
    expect(m.aimedIndex).toBeNull();
    expect(m.doors.every((d) => !d.isCandidate && d.progress === 0)).toBe(true);
  });

  it("문보다 길게 치면 그 문은 후보가 아니다", () => {
    const m = matchDoors("금세요", doors);
    expect(m.doors[0].isCandidate).toBe(false);
    expect(m.dead).toBe(true);
  });

  it("3지선다: 몇 까지는 둘(몇일·몇칠)이 남고 며 는 셋 다", () => {
    const boss = ["며칠", "몇일", "몇칠"];
    expect(matchDoors("며", boss).doors.filter((d) => d.isCandidate)).toHaveLength(3);
    const m = matchDoors("몇ㅇ", boss);
    expect(m.aimedIndex).toBe(1);
    const m2 = matchDoors("며치", boss);
    expect(m2.aimedIndex).toBe(0);
  });

  it("겹모음은 두 타로 진행한다(ㅚ = ㅗ+ㅣ)", () => {
    const m = matchDoors("호", ["횟수", "회수"]);
    expect(m.doors[0].progress).toBeCloseTo(2 / 6);
    expect(m.doors[1].progress).toBeCloseTo(2 / 5);
  });

  it("앞뒤 공백은 무시한다", () => {
    expect(matchDoors(" 금세 ", doors).exactIndex).toBe(0);
  });

  it("문이 없으면 dead 도 조준도 없다", () => {
    const m = matchDoors("가", []);
    expect(m.doors).toEqual([]);
    expect(m.aimedIndex).toBeNull();
  });
});

describe("resolveAttempt: 자동 확정", () => {
  const doors = ["며칠", "몇일"];

  it("바른 문과 정확히 같으면 통과", () => {
    expect(resolveAttempt("며칠", doors, "며칠")).toEqual({ kind: "pass", index: 0, text: "며칠" });
  });
  it("틀린 문과 정확히 같으면 충돌", () => {
    expect(resolveAttempt("몇일", doors, "며칠")).toEqual({ kind: "crash", index: 1, text: "몇일" });
  });
  it("중간 오타·미완성은 확정하지 않는다(벌점 없음)", () => {
    expect(resolveAttempt("며", doors, "며칠")).toBeNull();
    expect(resolveAttempt("멱", doors, "며칠")).toBeNull();
    expect(resolveAttempt("", doors, "며칠")).toBeNull();
  });
  it("앞뒤 공백은 무시하고 확정", () => {
    expect(resolveAttempt(" 며칠 ", doors, "며칠")?.kind).toBe("pass");
  });
});
