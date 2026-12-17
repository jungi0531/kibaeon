import { describe, expect, it } from "vitest";
import { lobbyShortcut } from "./shortcuts";

const key = (code: string, over: Partial<Parameters<typeof lobbyShortcut>[0]> = {}) => ({
  code,
  editable: false,
  composing: false,
  modifier: false,
  repeat: false,
  ...over,
});

describe("lobbyShortcut (로비 키캡 단축키)", () => {
  it("물리 키 위치(code)로 판단해 한글 자판이어도 동작한다", () => {
    expect(lobbyShortcut(key("KeyN"))).toBe("create");
    expect(lobbyShortcut(key("KeyJ"))).toBe("code");
    expect(lobbyShortcut(key("KeyP"))).toBe("practice");
  });

  it("다른 키는 무시", () => {
    expect(lobbyShortcut(key("KeyA"))).toBeNull();
    expect(lobbyShortcut(key("Enter"))).toBeNull();
    expect(lobbyShortcut(key(""))).toBeNull();
  });

  it("입력 중·조합 중·조합키·자동 반복이면 무시", () => {
    expect(lobbyShortcut(key("KeyN", { editable: true }))).toBeNull();
    expect(lobbyShortcut(key("KeyN", { composing: true }))).toBeNull();
    expect(lobbyShortcut(key("KeyN", { modifier: true }))).toBeNull();
    expect(lobbyShortcut(key("KeyN", { repeat: true }))).toBeNull();
  });
});
