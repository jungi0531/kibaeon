import { describe, expect, it } from "vitest";
import { disambiguateNicknames, nicknameKey } from "./nicknames";

const p = (playerId: string, nickname: string, joinedAt: number) => ({ playerId, nickname, joinedAt });

describe("nicknameKey", () => {
  it("앞뒤 공백 제거, 연속 공백 하나로, 대소문자 무시", () => {
    expect(nicknameKey("  Kim   Chul  ")).toBe("kim chul");
    expect(nicknameKey("철수")).toBe(nicknameKey(" 철수 "));
  });
});

describe("disambiguateNicknames", () => {
  it("빈 목록", () => {
    expect(disambiguateNicknames([])).toEqual(new Map());
  });
  it("겹치지 않으면 그대로", () => {
    const names = disambiguateNicknames([p("a", "철수", 1), p("b", "영희", 2)]);
    expect(names).toEqual(new Map([["a", "철수"], ["b", "영희"]]));
  });
  it("둘이 같으면 먼저 들어온 사람은 그대로, 나중 사람은 (2)", () => {
    const names = disambiguateNicknames([p("a", "철수", 1), p("b", "철수", 2)]);
    expect(names.get("a")).toBe("철수");
    expect(names.get("b")).toBe("철수(2)");
  });
  it("셋이 같으면 (2), (3)", () => {
    const names = disambiguateNicknames([p("c", "철수", 3), p("a", "철수", 1), p("b", "철수", 2), p("d", "영희", 0)]);
    expect([...["a", "b", "c", "d"].map((id) => names.get(id))]).toEqual(["철수", "철수(2)", "철수(3)", "영희"]);
  });
  it("대소문자·공백만 다르면 같은 이름으로 본다(보이는 이름은 각자 그대로 + 번호)", () => {
    const names = disambiguateNicknames([p("a", "Kim", 1), p("b", "kim", 2), p("c", " 철수 ", 3), p("d", "철수", 4)]);
    expect(names.get("a")).toBe("Kim");
    expect(names.get("b")).toBe("kim(2)");
    expect(names.get("c")).toBe(" 철수 ");
    expect(names.get("d")).toBe("철수(2)");
  });
  it("입력 순서와 상관없이 같은 결과(양쪽 화면이 같다)", () => {
    const list = [p("a", "철수", 1), p("b", "철수", 2), p("c", "철수", 3)];
    const forward = disambiguateNicknames(list);
    const backward = disambiguateNicknames([...list].reverse());
    expect(backward).toEqual(forward);
  });
  it("들어온 시각이 같으면 playerId 순(sortMembers 와 같음)", () => {
    const names = disambiguateNicknames([p("bbb", "철수", 5), p("aaa", "철수", 5)]);
    expect(names.get("aaa")).toBe("철수");
    expect(names.get("bbb")).toBe("철수(2)");
  });
  it("같은 playerId 가 두 번 오면 하나로 본다", () => {
    const names = disambiguateNicknames([p("a", "철수", 1), p("a", "철수", 1)]);
    expect(names).toEqual(new Map([["a", "철수"]]));
  });
  it("번호 붙인 이름이 다른 사람의 진짜 이름과 겹치면 다음 번호로 피한다(보이는 이름은 늘 서로 다르다)", () => {
    const names = disambiguateNicknames([p("c", "철수(2)", 1), p("a", "철수", 2), p("b", "철수", 3)]);
    expect(names.get("c")).toBe("철수(2)");
    expect(names.get("a")).toBe("철수");
    expect(names.get("b")).toBe("철수(3)");
    const later = disambiguateNicknames([p("a", "철수", 1), p("b", "철수", 2), p("c", "철수(2)", 3)]);
    expect(new Set(later.values()).size).toBe(3);
  });
});
