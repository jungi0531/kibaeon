import { describe, expect, it } from "vitest";
import type { Phase } from "./machine";
import { duelInputLock, duelInputPlaceholder } from "./input-lock";

describe("맞대결 입력 잠금(readOnly) ↔ 입력 허용", () => {
  it("카운트다운: 입력창은 열려 있지만(iOS 키보드 미리 열기) 입력은 세션에 반영하지 않음", () => {
    expect(duelInputLock({ phase: "countdown", done: false })).toEqual({ readOnly: false, accepting: false });
  });
  it("경기 중: 입력 가능", () => {
    expect(duelInputLock({ phase: "playing", done: false })).toEqual({ readOnly: false, accepting: true });
  });
  it("완주하면 readOnly", () => {
    expect(duelInputLock({ phase: "playing", done: true })).toEqual({ readOnly: true, accepting: false });
    expect(duelInputLock({ phase: "countdown", done: true })).toEqual({ readOnly: true, accepting: false });
  });
  it("경기 밖 단계는 readOnly", () => {
    const rest: Phase[] = ["lobby", "between", "finished"];
    for (const phase of rest) expect(duelInputLock({ phase, done: false })).toEqual({ readOnly: true, accepting: false });
  });
});

describe("맞대결 입력창 안내 문구", () => {
  const base = { phase: "countdown" as Phase, done: false, coarse: false };
  it("카운트다운: 데스크톱은 곧 시작, 터치 기기는 탭해서 키보드 열기", () => {
    expect(duelInputPlaceholder(base)).toBe("곧 시작해요…");
    expect(duelInputPlaceholder({ ...base, coarse: true })).toBe("탭해서 키보드를 미리 열어 두세요");
  });
  it("390px 입력창에 들어가게 짧게(공백 포함 20자 이하)", () => {
    expect(Array.from(duelInputPlaceholder({ ...base, coarse: true })).length).toBeLessThanOrEqual(20);
  });
  it("경기 중·완주", () => {
    expect(duelInputPlaceholder({ ...base, phase: "playing" })).toBe("위 문장을 따라 쳐 보세요");
    expect(duelInputPlaceholder({ ...base, phase: "playing", coarse: true })).toBe("위 문장을 따라 쳐 보세요");
    expect(duelInputPlaceholder({ ...base, phase: "playing", done: true })).toBe("완주했어요!");
  });
});
