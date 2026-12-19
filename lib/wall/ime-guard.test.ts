import { describe, expect, it } from "vitest";
import {
  INITIAL_IME_GUARD,
  alreadySubmitted,
  deferDiscard,
  inputIsComposing,
  filterInput,
  leftoverOnWallChange,
  markSubmitted,
  stripResidue,
  type ImeGuardState,
} from "./ime-guard";

/** 입력 이벤트 여러 개를 차례로 흘려 보낸다 */
const feed = (state: ImeGuardState, events: { value: string; composing: boolean }[]) => {
  let s = state;
  const shown: string[] = [];
  const resolvable: boolean[] = [];
  for (const e of events) {
    const r = filterInput(s, e);
    s = r.state;
    shown.push(r.value);
    resolvable.push(r.canResolve);
  }
  return { state: s, shown, resolvable };
};

describe("stripResidue: 직전 확정 텍스트의 잔여 떼어내기", () => {
  it("직전 텍스트 전체가 다시 들어오면 모두 잔여", () => {
    expect(stripResidue("금세", "금세")).toEqual({ rest: "", residue: true });
  });
  it("마지막 글자(조합 중이던 음절)만 남아 있으면 잔여", () => {
    expect(stripResidue("세", "금세")).toEqual({ rest: "", residue: true });
  });
  it("잔여 뒤에 새로 친 자모는 남긴다", () => {
    expect(stripResidue("세ㅁ", "금세")).toEqual({ rest: "ㅁ", residue: true });
    expect(stripResidue("금세며", "금세")).toEqual({ rest: "며", residue: true });
  });
  it("새 자모가 잔여 음절의 받침으로 붙어 버린 경우(세+ㅁ → 셈) 붙은 자모만 남긴다", () => {
    expect(stripResidue("셈", "금세")).toEqual({ rest: "ㅁ", residue: true });
  });
  it("관계없는 입력은 그대로", () => {
    expect(stripResidue("며", "금세")).toEqual({ rest: "며", residue: false });
    expect(stripResidue("", "금세")).toEqual({ rest: "", residue: false });
  });
  it("앞 공백은 무시하고 본다", () => {
    expect(stripResidue(" 세", "금세")).toEqual({ rest: "", residue: true });
  });
});

describe("leftoverOnWallChange: 벽이 바뀔 때 입력창에 남은 글자", () => {
  it("비었으면 할 일 없음", () => {
    expect(leftoverOnWallChange("", false)).toBe("none");
    expect(leftoverOnWallChange("  ", true)).toBe("none");
  });
  it("조합이 끝났으면 바로 비운다", () => {
    expect(leftoverOnWallChange("며ㅊ", false)).toBe("clear");
  });
  it("조합 중이면 IME 를 깨지 않게 조합이 끝난 뒤 비운다(blur·readOnly 없이)", () => {
    expect(leftoverOnWallChange("며ㅊ", true)).toBe("defer");
  });
});

describe("iOS Safari: 조합 중 자동 확정 뒤 잔여 방어", () => {
  it("금세 조합 중 확정 → 다음 키(ㅁ)가 남은 '세'와 함께 들어와도 ㅁ 만 남긴다", () => {
    let s = feed(INITIAL_IME_GUARD, [
      { value: "금", composing: true },
      { value: "금ㅅ", composing: true },
      { value: "금세", composing: true },
    ]).state;
    s = markSubmitted(s, { text: "금세", wallKey: "w1", composing: true });
    const r = feed(s, [
      { value: "세ㅁ", composing: true },
      { value: "며", composing: true },
      { value: "며", composing: false },
    ]);
    expect(r.shown).toEqual(["ㅁ", "며", "며"]);
    expect(r.resolvable).toEqual([true, true, true]);
    expect(r.state.pending).toBe("none");
  });

  it("다음 자모가 잔여 음절 받침으로 합쳐져도(셈) ㅁ 으로 되돌린다", () => {
    const s = markSubmitted(INITIAL_IME_GUARD, { text: "금세", wallKey: "w1", composing: true });
    expect(feed(s, [{ value: "셈", composing: true }]).shown).toEqual(["ㅁ"]);
  });

  it("compositionend 가 확정된 옛 값으로 오고, Safari 가 같은 값으로 input 을 한 번 더 보내도 모두 삼킨다", () => {
    const s = markSubmitted(INITIAL_IME_GUARD, { text: "금세", wallKey: "w1", composing: true });
    const r = feed(s, [
      { value: "금세", composing: false },
      { value: "금세", composing: false },
      { value: "ㅁ", composing: true },
    ]);
    expect(r.shown).toEqual(["", "", "ㅁ"]);
    expect(r.state.pending).toBe("none");
    expect(r.state.echo).toBeNull();
  });

  it("데스크톱 크롬: 비운 뒤 compositionend 가 빈 값으로 오면 잔여 방어를 끝낸다", () => {
    const s = markSubmitted(INITIAL_IME_GUARD, { text: "금세", wallKey: "w1", composing: true });
    const r = feed(s, [{ value: "", composing: false }]);
    expect(r.shown).toEqual([""]);
    expect(r.state.pending).toBe("none");
  });

  it("조합이 끝난 뒤에는 같은 음절을 새로 쳐도 잔여로 보지 않는다(오탐 없음)", () => {
    const s = markSubmitted(INITIAL_IME_GUARD, { text: "금세", wallKey: "w1", composing: true });
    const r = feed(s, [
      { value: "", composing: false },
      { value: "세", composing: true },
    ]);
    expect(r.shown).toEqual(["", "세"]);
  });

  it("조합이 끝난 상태(Enter·compositionend)에서 확정하면 같은 값 메아리 한 번만 삼킨다", () => {
    const s = markSubmitted(INITIAL_IME_GUARD, { text: "금세", wallKey: "w1", composing: false });
    expect(s.pending).toBe("none");
    const r = feed(s, [
      { value: "금세", composing: false },
      { value: "금세", composing: false },
    ]);
    expect(r.shown).toEqual(["", "금세"]);
  });

  it("메아리가 아닌 새 입력이 먼저 오면 메아리 방어를 버린다", () => {
    const s = markSubmitted(INITIAL_IME_GUARD, { text: "금세", wallKey: "w1", composing: false });
    const r = feed(s, [
      { value: "ㅁ", composing: true },
      { value: "금세", composing: false },
    ]);
    expect(r.shown).toEqual(["ㅁ", "금세"]);
  });
});

describe("벽 키 기반 중복 확정 방지", () => {
  it("같은 벽은 한 번만 확정한다(compositionend 와 input 이 둘 다 일치해도)", () => {
    const s = markSubmitted(INITIAL_IME_GUARD, { text: "금세", wallKey: "w1", composing: true });
    expect(alreadySubmitted(s, "w1")).toBe(true);
    expect(alreadySubmitted(s, "w2")).toBe(false);
    expect(alreadySubmitted(INITIAL_IME_GUARD, "w1")).toBe(false);
  });
});

describe("벽 전환 때 조합 중이던 글자 버리기(discard)", () => {
  it("조합 중에는 보여 주되 확정은 막고, 조합이 끝나면 비운 뒤 메아리도 삼킨다", () => {
    const s = deferDiscard(INITIAL_IME_GUARD);
    const r = feed(s, [
      { value: "며치", composing: true },
      { value: "며칠", composing: false },
      { value: "며칠", composing: false },
      { value: "ㄱ", composing: true },
    ]);
    expect(r.shown).toEqual(["며치", "", "", "ㄱ"]);
    expect(r.resolvable).toEqual([false, false, false, true]);
    expect(r.state.pending).toBe("none");
  });

  it("조합이 끝난 값이 빈 값이면 메아리 방어 없이 끝낸다", () => {
    const r = feed(deferDiscard(INITIAL_IME_GUARD), [{ value: "", composing: false }]);
    expect(r.state.echo).toBeNull();
    expect(r.state.pending).toBe("none");
  });
});

describe("기본 상태", () => {
  it("아무 방어도 없으면 값을 그대로 통과시킨다", () => {
    const r = filterInput(INITIAL_IME_GUARD, { value: "금", composing: true });
    expect(r).toEqual({ state: INITIAL_IME_GUARD, value: "금", canResolve: true });
  });
});

describe("inputIsComposing: input 이벤트마다 조합 여부 다시 판단", () => {
  it("브라우저가 조합 중이라고 하면 조합 중", () => {
    expect(inputIsComposing({ remembered: false, nativeIsComposing: true, inputType: "insertText" })).toBe(true);
    expect(inputIsComposing({ remembered: false, nativeIsComposing: false, inputType: "insertCompositionText" })).toBe(true);
  });
  it("compositionend 없이 일반 입력이 오면(Gboard 등) 기억해 둔 조합 상태를 버린다", () => {
    expect(inputIsComposing({ remembered: true, nativeIsComposing: false, inputType: "insertText" })).toBe(false);
    expect(inputIsComposing({ remembered: true, nativeIsComposing: false, inputType: "deleteContentBackward" })).toBe(false);
  });
  it("inputType 을 모르는 옛 브라우저는 composition 이벤트로 기억한 상태를 따른다", () => {
    expect(inputIsComposing({ remembered: true, nativeIsComposing: false, inputType: undefined })).toBe(true);
    expect(inputIsComposing({ remembered: false, nativeIsComposing: false, inputType: "" })).toBe(false);
  });
});
