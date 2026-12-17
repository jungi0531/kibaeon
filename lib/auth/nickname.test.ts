import { describe, expect, it } from "vitest";
import { isValidNickname } from "@/lib/duel/identity";
import { DEFAULT_NICKNAME, defaultNickname } from "./nickname";

describe("defaultNickname (구글 정보 → 기본 닉네임)", () => {
  it("full_name 을 먼저 쓴다", () => {
    expect(defaultNickname({ full_name: "홍길동", name: "길동" }, "a@b.com")).toBe("홍길동");
  });

  it("full_name 이 없으면 name", () => {
    expect(defaultNickname({ name: "Gil Dong" }, "a@b.com")).toBe("Gil Dong");
  });

  it("이름이 없으면 이메일 앞부분", () => {
    expect(defaultNickname({}, "typing.king@gmail.com")).toBe("typing.king");
    expect(defaultNickname(null, "kim@x.com")).toBe("kim");
  });

  it("아무것도 없으면 기본값", () => {
    expect(defaultNickname(undefined, null)).toBe(DEFAULT_NICKNAME);
    expect(defaultNickname({ full_name: "   " }, "@x.com")).toBe(DEFAULT_NICKNAME);
    expect(isValidNickname(DEFAULT_NICKNAME)).toBe(true);
  });

  it("12자로 자르고 공백 정리", () => {
    expect(defaultNickname({ full_name: "  Alexander   Maximilian Hamilton " }, null)).toBe("Alexander Ma");
    expect(defaultNickname({}, "abcdefghijklmnopq@x.com")).toBe("abcdefghijkl");
  });

  it("문자열이 아닌 값은 무시", () => {
    expect(defaultNickname({ full_name: 42, name: ["x"] }, "lee@x.com")).toBe("lee");
  });

  it("결과는 언제나 닉네임 규칙(1~12자)을 지킨다", () => {
    const samples: [unknown, string | null][] = [
      [{ full_name: "가".repeat(30) }, null],
      [{ name: " a " }, null],
      [{}, "  spaced  name  @x.com"],
      [{}, "x"],
    ];
    for (const [meta, email] of samples) expect(isValidNickname(defaultNickname(meta, email))).toBe(true);
  });
});
