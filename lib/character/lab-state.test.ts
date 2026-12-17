import { describe, expect, it } from "vitest";
import { HIT_MS, INITIAL_LAB_STATE, TYPING_IDLE_MS, labButtonHighlight, labReducer, type LabState } from "./lab-state";

const at = (patch: Partial<LabState>): LabState => ({ ...INITIAL_LAB_STATE, ...patch });

describe("labReducer: 미리보기 상태", () => {
  it("처음은 기본, 타수 0, 맞은 횟수 0", () => {
    expect(INITIAL_LAB_STATE).toEqual({ state: "idle", resumeTo: "idle", keystrokes: 0, hits: 0 });
  });

  it("시간 상수", () => {
    expect(TYPING_IDLE_MS).toBe(1000);
    expect(HIT_MS).toBeGreaterThan(500);
  });

  it("버튼으로 상태를 고른다", () => {
    expect(labReducer(INITIAL_LAB_STATE, { type: "select", state: "win" })).toEqual(at({ state: "win", resumeTo: "win" }));
  });

  it("입력이 오면 타이핑으로 바뀌고 타수가 하나 는다", () => {
    const s1 = labReducer(at({ state: "win", resumeTo: "win" }), { type: "keystroke" });
    expect(s1).toEqual(at({ state: "typing", resumeTo: "typing", keystrokes: 1 }));
    expect(labReducer(s1, { type: "keystroke" }).keystrokes).toBe(2);
  });

  it("타이핑이 멈추면 기본으로", () => {
    expect(labReducer(at({ state: "typing", resumeTo: "typing", keystrokes: 3 }), { type: "typingIdle" })).toEqual(
      at({ state: "idle", resumeTo: "idle", keystrokes: 3 }),
    );
  });

  it("타이핑이 아닐 때 온 늦은 typingIdle 은 무시(같은 객체)", () => {
    const s = at({ state: "win", resumeTo: "win" });
    expect(labReducer(s, { type: "typingIdle" })).toBe(s);
  });

  it("맞으면 맞음, 끝나면 하던 상태로", () => {
    const hit = labReducer(at({ state: "lose", resumeTo: "lose" }), { type: "hit" });
    expect(hit).toEqual(at({ state: "hit", resumeTo: "lose", hits: 1 }));
    expect(labReducer(hit, { type: "hitDone" })).toEqual(at({ state: "lose", resumeTo: "lose", hits: 1 }));
  });

  it("맞으면 맞은 횟수가 하나 는다", () => {
    const hit = labReducer(INITIAL_LAB_STATE, { type: "hit" });
    expect(hit.hits).toBe(1);
  });

  it("맞는 중에 또 맞으면 돌아갈 상태는 그대로 두고 맞은 횟수만 늘린다(흔들림 다시 시작)", () => {
    const hit = at({ state: "hit", resumeTo: "win", hits: 1 });
    expect(labReducer(hit, { type: "hit" })).toEqual({ ...hit, hits: 2 });
  });

  it("버튼 강조: 맞는 중에는 맞기 버튼만 켜진다", () => {
    expect(labButtonHighlight(INITIAL_LAB_STATE)).toBe("idle");
    const win = labReducer(INITIAL_LAB_STATE, { type: "select", state: "win" });
    expect(labButtonHighlight(win)).toBe("win");
    const hit = labReducer(win, { type: "hit" });
    expect(labButtonHighlight(hit)).toBe("hit");
    expect(labButtonHighlight(labReducer(hit, { type: "hitDone" }))).toBe("win");
  });

  it("맞는 중에 친 키는 세고, 끝나면 타이핑으로", () => {
    const s = labReducer(at({ state: "hit", resumeTo: "idle" }), { type: "keystroke" });
    expect(s).toEqual(at({ state: "hit", resumeTo: "typing", keystrokes: 1 }));
    expect(labReducer(s, { type: "hitDone" }).state).toBe("typing");
  });

  it("맞는 중에 타이핑이 멈추면 끝난 뒤 기본으로", () => {
    const s = labReducer(at({ state: "hit", resumeTo: "typing" }), { type: "typingIdle" });
    expect(s).toEqual(at({ state: "hit", resumeTo: "idle" }));
  });

  it("맞음이 아닐 때 온 늦은 hitDone 은 무시(같은 객체)", () => {
    const s = at({ state: "typing", resumeTo: "typing" });
    expect(labReducer(s, { type: "hitDone" })).toBe(s);
  });
});
