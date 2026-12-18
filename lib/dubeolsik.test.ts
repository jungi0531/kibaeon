import { describe, expect, it } from "vitest";
import { looksLikeHanYeongSlip, qwertyToHangul } from "./dubeolsik";

describe("qwertyToHangul (두벌식)", () => {
  it.each([
    ["dkssud", "안녕"],
    ["rkskek", "가나다"],
    ["tkfkdgo", "사랑해"],
    ["gksrmf", "한글"],
    ["dkssudgktpdy", "안녕하세요"],
  ])("기본 음절: %s → %s", (latin, hangul) => {
    expect(qwertyToHangul(latin)).toBe(hangul);
  });

  it("Shift 쌍자음: Q W E R T → ㅃ ㅉ ㄸ ㄲ ㅆ", () => {
    expect(qwertyToHangul("Q")).toBe("ㅃ");
    expect(qwertyToHangul("W")).toBe("ㅉ");
    expect(qwertyToHangul("E")).toBe("ㄸ");
    expect(qwertyToHangul("R")).toBe("ㄲ");
    expect(qwertyToHangul("T")).toBe("ㅆ");
    expect(qwertyToHangul("Rkcl")).toBe("까치");
    expect(qwertyToHangul("Qkd")).toBe("빵");
    expect(qwertyToHangul("Ekf")).toBe("딸");
    expect(qwertyToHangul("Wkr")).toBe("짝");
  });

  it("Shift 모음: O → ㅒ, P → ㅖ", () => {
    expect(qwertyToHangul("O")).toBe("ㅒ");
    expect(qwertyToHangul("P")).toBe("ㅖ");
    expect(qwertyToHangul("dO")).toBe("얘");
    expect(qwertyToHangul("rP")).toBe("계");
  });

  it("다른 대문자는 소문자와 같다", () => {
    expect(qwertyToHangul("DKSSUD")).toBe("안녕");
  });

  it.each([
    ["rhk", "과"],
    ["dho", "왜"],
    ["ghl", "회"],
    ["dnj", "워"],
    ["dnp", "웨"],
    ["dnl", "위"],
    ["dml", "의"],
  ])("겹모음: %s → %s", (latin, hangul) => {
    expect(qwertyToHangul(latin)).toBe(hangul);
  });

  it("겹모음 뒤 받침", () => {
    expect(qwertyToHangul("rhkd")).toBe("광");
    expect(qwertyToHangul("dnjs")).toBe("원");
  });

  it.each([
    ["rkt", "갓"],
    ["Ekfr", "딹"],
    ["ekfr", "닭"],
    ["djqt", "없"],
    ["dksw", "앉"],
    ["aksg", "많"],
    ["ekfa", "닮"],
    ["dufq", "엷"],
    ["ehft", "돐"],
    ["gkfx", "핥"],
    ["dmfv", "읊"],
    ["dlfg", "잃"],
    ["sjr", "넉"],
    ["sjrt", "넋"],
  ])("겹받침: %s → %s", (latin, hangul) => {
    expect(qwertyToHangul(latin)).toBe(hangul);
  });

  it("받침 이동: 모음이 오면 받침이 다음 글자 첫소리로", () => {
    expect(qwertyToHangul("ekfrl")).toBe("달기");
    expect(qwertyToHangul("djqtdjdy")).toBe("없어요");
    expect(qwertyToHangul("dksk")).toBe("아나");
    expect(qwertyToHangul("dkswk")).toBe("안자");
    expect(qwertyToHangul("sjrtdl")).toBe("넋이");
    expect(qwertyToHangul("djqtk")).toBe("업사");
  });

  it("쌍자음은 받침이 될 수 있는 것(ㄲ ㅆ)만 받침, 나머지는 새 글자", () => {
    expect(qwertyToHangul("rkR")).toBe("갂");
    expect(qwertyToHangul("dlT")).toBe("있");
    expect(qwertyToHangul("rkE")).toBe("가ㄸ");
    expect(qwertyToHangul("rkEk")).toBe("가따");
  });

  it("홑자모는 호환용 자모로 남는다", () => {
    expect(qwertyToHangul("rrr")).toBe("ㄱㄱㄱ");
    expect(qwertyToHangul("k")).toBe("ㅏ");
    expect(qwertyToHangul("kk")).toBe("ㅏㅏ");
    expect(qwertyToHangul("hk")).toBe("ㅘ");
    expect(qwertyToHangul("rkk")).toBe("가ㅏ");
    expect(qwertyToHangul("r")).toBe("ㄱ");
  });

  it("글자가 아닌 것은 그대로 지나가고 조합을 끊는다", () => {
    expect(qwertyToHangul("dkssud, gkdl!")).toBe("안녕, 하이!");
    expect(qwertyToHangul("rk1k")).toBe("가1ㅏ");
    expect(qwertyToHangul("")).toBe("");
    expect(qwertyToHangul("안녕 123")).toBe("안녕 123");
  });
});

describe("looksLikeHanYeongSlip (한영키 실수)", () => {
  it("변환이 목표와 같거나 목표의 앞부분이면 한영 실수", () => {
    expect(looksLikeHanYeongSlip("dkssud", "안녕")).toBe(true);
    expect(looksLikeHanYeongSlip("dkssud", "안녕하세요")).toBe(true);
    expect(looksLikeHanYeongSlip("rk", "가나다")).toBe(true);
  });

  it("목표와 조금 달라도 대부분 한글 음절이 되면 한영 실수", () => {
    expect(looksLikeHanYeongSlip("dkssue", "안녕")).toBe(true); // 안녇: 마지막 받침만 다름
    expect(looksLikeHanYeongSlip("gkfnrk", "하루가")).toBe(true);
  });

  it("끝의 미완성 자모 하나는 비율에서 뺀다(알아채고 지우는 중)", () => {
    expect(looksLikeHanYeongSlip("dkss", "안녕")).toBe(true); // 안ㄴ
    expect(looksLikeHanYeongSlip("rrr", "가")).toBe(false);
  });

  it("두 글자보다 짧으면 아니다", () => {
    expect(looksLikeHanYeongSlip("d", "안")).toBe(false);
    expect(looksLikeHanYeongSlip("", "안")).toBe(false);
  });

  it("로마자가 아닌 것이 섞이면 아니다", () => {
    expect(looksLikeHanYeongSlip("dk1", "안")).toBe(false);
    expect(looksLikeHanYeongSlip("dk ss", "안녕")).toBe(false);
    expect(looksLikeHanYeongSlip("안녕", "안녕")).toBe(false);
  });

  it("변환해도 한글 음절이 거의 안 되면 아니다(그냥 영어)", () => {
    expect(looksLikeHanYeongSlip("hello", "안녕")).toBe(false);
    expect(looksLikeHanYeongSlip("rrr", "가")).toBe(false);
    expect(looksLikeHanYeongSlip("xyz", "가나")).toBe(false); // 툨: 음절이지만 목표와 무관
  });

  it("음절이 되어도 목표와 앞부분이 맞지 않으면 아니다", () => {
    expect(looksLikeHanYeongSlip("gksrmf", "안녕")).toBe(false);
    expect(looksLikeHanYeongSlip("fkssud", "안녕")).toBe(false);
  });

  it("목표에 한글이 없으면 아니다", () => {
    expect(looksLikeHanYeongSlip("dkssud", "hello")).toBe(false);
    expect(looksLikeHanYeongSlip("dkssud", "")).toBe(false);
  });
});
