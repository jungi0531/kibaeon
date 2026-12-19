import { describe, expect, it } from "vitest";
import type { BatteryPhase } from "./room";
import { batteryInputLock, batteryInputPlaceholder, countdownLeftover, tapFocusesInput } from "./input-lock";

describe("입력 잠금(readOnly) ↔ 제출 허용", () => {
  it("카운트다운 + 참가자 + 생존: 입력창은 열려 있지만(키보드 미리 열기) 제출은 안 됨", () => {
    expect(batteryInputLock({ phase: "countdown", isPlayer: true, alive: true })).toEqual({ readOnly: false, canSubmit: false });
  });
  it("경기 중 + 참가자 + 생존: 입력·제출 모두 가능", () => {
    expect(batteryInputLock({ phase: "playing", isPlayer: true, alive: true })).toEqual({ readOnly: false, canSubmit: true });
  });
  it("관전자(명단에 없음)는 phase 와 상관없이 readOnly", () => {
    for (const phase of ["watching", "countdown", "playing"] as const) {
      expect(batteryInputLock({ phase, isPlayer: false, alive: false })).toEqual({ readOnly: true, canSubmit: false });
    }
  });
  it("방전 탈락자는 readOnly(카운트다운·경기 중 모두)", () => {
    expect(batteryInputLock({ phase: "playing", isPlayer: true, alive: false })).toEqual({ readOnly: true, canSubmit: false });
    expect(batteryInputLock({ phase: "countdown", isPlayer: true, alive: false })).toEqual({ readOnly: true, canSubmit: false });
  });
  it("대기·끝·방장 나감 단계는 참가자라도 readOnly", () => {
    const rest: BatteryPhase[] = ["waiting", "finished", "hostLeft"];
    for (const phase of rest) expect(batteryInputLock({ phase, isPlayer: true, alive: true })).toEqual({ readOnly: true, canSubmit: false });
  });
});

describe("카운트다운 중 친 글자 정리(경기 시작 순간)", () => {
  it("빈 입력이면 할 일 없음", () => {
    expect(countdownLeftover("", false)).toBe("none");
    expect(countdownLeftover("", true)).toBe("none");
  });
  it("조합이 끝난 글자는 바로 비움", () => {
    expect(countdownLeftover("사과", false)).toBe("clear");
    expect(countdownLeftover(" ", false)).toBe("clear");
  });
  it("조합 중이면 IME 를 깨지 않게 조합이 끝난 뒤로 미룸", () => {
    expect(countdownLeftover("삭", true)).toBe("defer");
  });
});

describe("빈 곳 탭 → 입력창 포커스", () => {
  const base = { canFocus: true, pointerType: "touch", onInteractive: false };
  it("참가자·생존이 터치/펜으로 빈 곳을 누르면 포커스", () => {
    expect(tapFocusesInput(base)).toBe(true);
    expect(tapFocusesInput({ ...base, pointerType: "pen" })).toBe(true);
  });
  it("입력창·버튼 등 상호작용 요소 위는 기본 동작 그대로", () => {
    expect(tapFocusesInput({ ...base, onInteractive: true })).toBe(false);
  });
  it("관전자·탈락자(readOnly)는 포커스하지 않음", () => {
    expect(tapFocusesInput({ ...base, canFocus: false })).toBe(false);
  });
  it("마우스는 건드리지 않음(데스크톱 텍스트 선택·클릭 그대로)", () => {
    expect(tapFocusesInput({ ...base, pointerType: "mouse" })).toBe(false);
  });
});

describe("입력창 안내 문구", () => {
  const base = { phase: "countdown" as BatteryPhase, isPlayer: true, out: false, coarse: false };
  it("카운트다운: 데스크톱은 곧 시작, 터치 기기는 탭해서 키보드 열기", () => {
    expect(batteryInputPlaceholder(base)).toBe("곧 시작해요…");
    expect(batteryInputPlaceholder({ ...base, coarse: true })).toBe("탭해서 키보드를 미리 열어 두세요");
  });
  it("390px 입력창에 들어가게 짧게(공백 포함 20자 이하)", () => {
    expect(Array.from(batteryInputPlaceholder({ ...base, coarse: true })).length).toBeLessThanOrEqual(20);
  });
  it("경기 중·탈락·관전", () => {
    expect(batteryInputPlaceholder({ ...base, phase: "playing" })).toBe("단어를 치고 Enter");
    expect(batteryInputPlaceholder({ ...base, phase: "playing", out: true })).toBe("방전됐어요. 남은 경기를 지켜봐요");
    expect(batteryInputPlaceholder({ ...base, phase: "watching", isPlayer: false })).toBe("구경 중이에요");
  });
  it("탈락자·관전자는 카운트다운이어도 키보드 안내를 띄우지 않음", () => {
    expect(batteryInputPlaceholder({ ...base, coarse: true, out: true })).toBe("방전됐어요. 남은 경기를 지켜봐요");
    expect(batteryInputPlaceholder({ ...base, coarse: true, isPlayer: false })).toBe("구경 중이에요");
  });
});
