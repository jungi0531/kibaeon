import { describe, expect, it } from "vitest";
import { initialTapGate, tapStep, type TapGate, type TapInput } from "./tap";

const run = (inputs: TapInput[], gate: TapGate = initialTapGate) => {
  const fired: boolean[] = [];
  for (const input of inputs) {
    const step = tapStep(gate, input);
    fired.push(step.fire);
    gate = step.gate;
  }
  return { fired, gate };
};

const down = (pointerType = "touch", button = 0): TapInput => ({ kind: "pointerdown", pointerType, button });
const key = (k: string, repeat = false): TapInput => ({ kind: "keydown", key: k, repeat });
const click = (detail: number): TapInput => ({ kind: "click", detail });

describe("tapStep: 캐릭터 누르기(말랑 + 키 소리)", () => {
  it("터치·펜·마우스 왼쪽 버튼 pointerdown 에서 바로 낸다", () => {
    expect(run([down("touch")]).fired).toEqual([true]);
    expect(run([down("pen")]).fired).toEqual([true]);
    expect(run([down("mouse", 0)]).fired).toEqual([true]);
  });
  it("마우스 오른쪽·가운데 버튼은 무시", () => {
    expect(run([down("mouse", 2), down("mouse", 1)]).fired).toEqual([false, false]);
  });
  it("포인터 누름 뒤 따라오는 click(detail ≥ 1)은 두 번 내지 않는다", () => {
    expect(run([down(), click(1)]).fired).toEqual([true, false]);
  });
  it("빠르게 연타하면 매번 낸다", () => {
    expect(run([down(), click(1), down(), click(2), down(), click(3)]).fired).toEqual([true, false, true, false, true, false]);
  });
  it("Enter·Space 는 키를 누를 때 내고, 이어지는 키보드 click(detail 0)은 삼킨다", () => {
    expect(run([key("Enter"), click(0)]).fired).toEqual([true, false]);
    expect(run([key(" "), click(0)]).fired).toEqual([true, false]);
  });
  it("키 연타도 매번 낸다", () => {
    expect(run([key("Enter"), click(0), key("Enter"), click(0)]).fired).toEqual([true, false, true, false]);
  });
  it("키를 꾹 눌러 반복되는 입력은 소리를 내지 않고 그 click 도 삼킨다", () => {
    expect(run([key("Enter"), click(0), key("Enter", true), click(0)]).fired).toEqual([true, false, false, false]);
  });
  it("다른 키는 무시", () => {
    expect(run([key("a"), key("Tab"), key("Escape")]).fired).toEqual([false, false, false]);
  });
  it("키 입력 없이 온 click(detail 0)은 보조기기 활성화로 보고 낸다", () => {
    expect(run([click(0)]).fired).toEqual([true]);
  });
  it("click 이 오지 않은 키 입력이 남아도 포커스를 잃으면 풀린다", () => {
    expect(run([key(" "), { kind: "blur" }, click(0)]).fired).toEqual([true, false, true]);
  });
  it("포인터 누름은 남은 키 입력 표시를 지운다", () => {
    expect(run([key(" "), down(), click(1), click(0)]).fired).toEqual([true, true, false, true]);
  });
});
