import { describe, expect, it } from "vitest";
import { radioKeyIndex } from "./radio-group";

describe("radioKeyIndex (라디오 그룹 화살표 이동)", () => {
  it("오른쪽·아래는 다음, 끝에서는 처음으로", () => {
    expect(radioKeyIndex("ArrowRight", 0, 3)).toBe(1);
    expect(radioKeyIndex("ArrowDown", 1, 3)).toBe(2);
    expect(radioKeyIndex("ArrowRight", 2, 3)).toBe(0);
  });
  it("왼쪽·위는 이전, 처음에서는 끝으로", () => {
    expect(radioKeyIndex("ArrowLeft", 2, 3)).toBe(1);
    expect(radioKeyIndex("ArrowUp", 1, 3)).toBe(0);
    expect(radioKeyIndex("ArrowLeft", 0, 3)).toBe(2);
  });
  it("Home·End 는 처음·끝", () => {
    expect(radioKeyIndex("Home", 2, 3)).toBe(0);
    expect(radioKeyIndex("End", 0, 3)).toBe(2);
  });
  it("다른 키는 null(기본 동작 유지)", () => {
    expect(radioKeyIndex("Tab", 0, 3)).toBeNull();
    expect(radioKeyIndex("Enter", 0, 3)).toBeNull();
    expect(radioKeyIndex(" ", 0, 3)).toBeNull();
    expect(radioKeyIndex("a", 0, 3)).toBeNull();
  });
  it("현재 위치가 목록 밖이면 다음은 처음, 이전은 끝", () => {
    expect(radioKeyIndex("ArrowRight", -1, 3)).toBe(0);
    expect(radioKeyIndex("ArrowLeft", -1, 3)).toBe(2);
  });
  it("하나뿐이면 그 자리, 비었으면 null", () => {
    expect(radioKeyIndex("ArrowRight", 0, 1)).toBe(0);
    expect(radioKeyIndex("End", 0, 1)).toBe(0);
    expect(radioKeyIndex("ArrowRight", 0, 0)).toBeNull();
    expect(radioKeyIndex("Home", 0, 0)).toBeNull();
  });
});
