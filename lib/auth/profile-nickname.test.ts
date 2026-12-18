import { describe, expect, it } from "vitest";
import {
  NICKNAME_WORDS,
  PROFILE_NICKNAME_MAX,
  PROFILE_NICKNAME_MIN,
  isValidProfileNickname,
  nicknameSaveError,
  randomNickname,
  validateProfileNickname,
} from "./profile-nickname";

/** 정해진 값들을 차례로 돌려주는 가짜 난수 */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("validateProfileNickname (로그인 닉네임 규칙: 2~12자, 한글·영문·숫자·밑줄)", () => {
  it("규칙에 맞으면 앞뒤 공백을 뗀 값", () => {
    expect(validateProfileNickname("키캡123")).toEqual({ ok: true, nickname: "키캡123" });
    expect(validateProfileNickname("  타닥_42  ")).toEqual({ ok: true, nickname: "타닥_42" });
    expect(validateProfileNickname("Abc_09")).toEqual({ ok: true, nickname: "Abc_09" });
  });

  it("빈 값·공백만", () => {
    expect(validateProfileNickname("")).toEqual({ ok: false, error: "닉네임을 적어 주세요." });
    expect(validateProfileNickname("   ")).toEqual({ ok: false, error: "닉네임을 적어 주세요." });
  });

  it("1자는 안 되고 2자부터", () => {
    expect(validateProfileNickname("가")).toEqual({ ok: false, error: "2자 이상으로 정해 주세요." });
    expect(validateProfileNickname("가나")).toEqual({ ok: true, nickname: "가나" });
    expect(validateProfileNickname("ab").ok).toBe(true);
  });

  it("12자까지, 13자는 안 됨", () => {
    expect(validateProfileNickname("가".repeat(12))).toEqual({ ok: true, nickname: "가".repeat(12) });
    expect(validateProfileNickname("a".repeat(13))).toEqual({ ok: false, error: "12자까지 쓸 수 있어요." });
    expect(validateProfileNickname("가".repeat(13)).ok).toBe(false);
  });

  it("가운데 띄어쓰기는 안 됨", () => {
    expect(validateProfileNickname("홍 길동")).toEqual({ ok: false, error: "띄어쓰기 없이 적어 주세요." });
    expect(validateProfileNickname("a\tb")).toEqual({ ok: false, error: "띄어쓰기 없이 적어 주세요." });
  });

  it("기호·이모지·낱자모는 안 됨", () => {
    const error = "한글·영문·숫자·밑줄(_)만 쓸 수 있어요.";
    expect(validateProfileNickname("키캡!")).toEqual({ ok: false, error });
    expect(validateProfileNickname("a.b")).toEqual({ ok: false, error });
    expect(validateProfileNickname("키캡😀")).toEqual({ ok: false, error });
    expect(validateProfileNickname("ㅋㅋ")).toEqual({ ok: false, error });
    expect(validateProfileNickname("é이름")).toEqual({ ok: false, error });
  });

  it("이모지는 글자 수가 아니라 문자 종류로 걸린다(서로게이트 쌍이 길이를 늘려도)", () => {
    expect(validateProfileNickname("😀")).toEqual({ ok: false, error: "2자 이상으로 정해 주세요." });
    expect(validateProfileNickname("😀😀").ok).toBe(false);
  });

  it("isValidProfileNickname 은 이미 다듬어진 값만 통과(앞뒤 공백도 실패)", () => {
    expect(isValidProfileNickname("키캡123")).toBe(true);
    expect(isValidProfileNickname(" 키캡")).toBe(false);
    expect(isValidProfileNickname("가")).toBe(false);
    expect(isValidProfileNickname("가".repeat(13))).toBe(false);
    expect(PROFILE_NICKNAME_MIN).toBe(2);
    expect(PROFILE_NICKNAME_MAX).toBe(12);
  });
});

describe("randomNickname (키보드 낱말 + 숫자 예시)", () => {
  it("낱말 목록의 낱말로 시작하고 숫자로 끝난다", () => {
    const name = randomNickname(seq(0, 0.5));
    expect(name.startsWith(NICKNAME_WORDS[0])).toBe(true);
    expect(name.slice(NICKNAME_WORDS[0].length)).toMatch(/^\d{1,3}$/);
  });

  it("난수에 따라 낱말과 숫자가 달라진다", () => {
    const a = randomNickname(seq(0, 0.1));
    const b = randomNickname(seq(0, 0.9));
    const c = randomNickname(seq(0.99, 0.1));
    expect(a).not.toBe(b);
    expect(a.startsWith(NICKNAME_WORDS[0])).toBe(true);
    expect(c.startsWith(NICKNAME_WORDS[NICKNAME_WORDS.length - 1])).toBe(true);
  });

  it("경계값(0, 1에 가까운 값, 1, 음수)에서도 규칙을 지킨다", () => {
    for (const r of [0, 0.999999, 1, -0.5, Number.NaN]) {
      expect(isValidProfileNickname(randomNickname(() => r))).toBe(true);
    }
  });

  it("낱말 목록은 모두 키보드 낱말이고, 가장 긴 낱말 + 세 자리 숫자도 12자 안", () => {
    expect(NICKNAME_WORDS.length).toBeGreaterThanOrEqual(5);
    for (const w of NICKNAME_WORDS) expect(isValidProfileNickname(`${w}999`)).toBe(true);
  });

  it("Math.random 으로 여러 번 만들어도 언제나 규칙에 맞는다", () => {
    for (let i = 0; i < 500; i++) expect(isValidProfileNickname(randomNickname())).toBe(true);
  });
});

describe("nicknameSaveError", () => {
  const TAKEN = "이미 쓰는 닉네임이에요. 다른 이름을 골라 주세요.";
  const GENERIC = "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  it("Postgres 고유 제약 위반(23505)은 '이미 쓰는 닉네임'", () => {
    expect(nicknameSaveError({ code: "23505", message: "duplicate key value violates unique constraint" })).toBe(TAKEN);
  });
  it("코드가 없어도 메시지에 닉네임 고유 인덱스 이름이 있으면 '이미 쓰는 닉네임'", () => {
    expect(nicknameSaveError({ message: 'duplicate key value violates unique constraint "profiles_nickname_normalized_key"' })).toBe(TAKEN);
  });
  it("그 밖의 오류·이상한 값은 일반 문구", () => {
    expect(nicknameSaveError({ code: "42501", message: "permission denied" })).toBe(GENERIC);
    expect(nicknameSaveError(new Error("network"))).toBe(GENERIC);
    expect(nicknameSaveError(null)).toBe(GENERIC);
    expect(nicknameSaveError(undefined)).toBe(GENERIC);
    expect(nicknameSaveError("23505")).toBe(GENERIC);
    expect(nicknameSaveError({ code: 23505 })).toBe(GENERIC);
  });
});
