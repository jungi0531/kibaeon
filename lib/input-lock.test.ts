import { describe, expect, it } from "vitest";
import { countdownInputRoute, countdownLeftover, tapFocusesInput } from "./input-lock";

describe("카운트다운 중 친 글자 정리(시작 순간)", () => {
  it("빈 입력이면 할 일 없음", () => {
    expect(countdownLeftover("", false)).toBe("none");
    expect(countdownLeftover("", true)).toBe("none");
  });
  it("조합이 끝난 글자는 바로 비움", () => {
    expect(countdownLeftover("안녕", false)).toBe("clear");
  });
  it("조합 중이면 조합이 끝난 뒤로 미룸", () => {
    expect(countdownLeftover("안", true)).toBe("defer");
  });
});

describe("입력값을 어디로 보낼지(세션 반영 여부)", () => {
  const base = { accepting: true, pendingClear: false, composing: false };
  it("경기 중이면 세션에 반영", () => {
    expect(countdownInputRoute(base)).toBe("apply");
    expect(countdownInputRoute({ ...base, composing: true })).toBe("apply");
  });
  it("카운트다운 중에는 화면에만 두고 세션에는 반영하지 않음(조합 중이어도)", () => {
    expect(countdownInputRoute({ ...base, accepting: false })).toBe("draft");
    expect(countdownInputRoute({ ...base, accepting: false, composing: true })).toBe("draft");
  });
  it("시작 순간 조합 중이던 글자: 조합이 이어지는 동안은 화면에만, 확정되면 비움", () => {
    expect(countdownInputRoute({ ...base, pendingClear: true, composing: true })).toBe("draft");
    expect(countdownInputRoute({ ...base, pendingClear: true, composing: false })).toBe("clear");
  });
  it("순서가 뒤바뀌어 카운트다운으로 돌아가도 반영하지 않음", () => {
    expect(countdownInputRoute({ ...base, accepting: false, pendingClear: true })).toBe("draft");
  });
});

describe("빈 곳 탭 → 입력창 포커스", () => {
  const base = { canFocus: true, pointerType: "touch", onInteractive: false };
  it("터치/펜으로 빈 곳을 누르면 포커스", () => {
    expect(tapFocusesInput(base)).toBe(true);
    expect(tapFocusesInput({ ...base, pointerType: "pen" })).toBe(true);
  });
  it("상호작용 요소 위·readOnly·마우스는 건드리지 않음", () => {
    expect(tapFocusesInput({ ...base, onInteractive: true })).toBe(false);
    expect(tapFocusesInput({ ...base, canFocus: false })).toBe(false);
    expect(tapFocusesInput({ ...base, pointerType: "mouse" })).toBe(false);
  });
});
