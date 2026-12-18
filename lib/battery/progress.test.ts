import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { candidateWords, jamoProgress, lockTarget } from "./progress";

describe("자모 진행률(jamoProgress)", () => {
  it("거미: ㄱ → 거 → 검(도깨비불) → 거미 가 한 타마다 오른다", () => {
    expect(jamoProgress("ㄱ", "거미")).toBe(1 / 4);
    expect(jamoProgress("거", "거미")).toBe(2 / 4);
    expect(jamoProgress("검", "거미")).toBe(3 / 4);
    expect(jamoProgress("거미", "거미")).toBe(1);
  });

  it("겹모음·겹받침은 편 길이(두벌식 키 수) 기준", () => {
    // 와플 = ㅇ ㅗ ㅏ ㅍ ㅡ ㄹ (6타)
    expect(jamoProgress("오", "와플")).toBe(2 / 6);
    expect(jamoProgress("와", "와플")).toBe(3 / 6);
    expect(jamoProgress("왚", "와플")).toBe(4 / 6);
  });

  it("빈 입력·공백·틀린 입력·빈 단어는 0, 앞뒤 공백은 무시", () => {
    expect(jamoProgress("", "거미")).toBe(0);
    expect(jamoProgress("   ", "거미")).toBe(0);
    expect(jamoProgress("ㄴ", "거미")).toBe(0);
    expect(jamoProgress("거무", "거미")).toBe(0);
    expect(jamoProgress("ㄱ", "")).toBe(0);
    expect(jamoProgress(" 거 ", "거미")).toBe(2 / 4);
  });

  it("단어보다 길게 치면 0(넘침은 틀림)", () => {
    expect(jamoProgress("거미요", "거미")).toBe(0);
  });

  it("NFD(자모 분리) 입력도 NFC 로 합쳐 같은 진행률", () => {
    const nfd = (s: string) => s.normalize("NFD");
    expect(nfd("거")).not.toBe("거");
    expect(jamoProgress(nfd("거"), "거미")).toBe(2 / 4);
    expect(jamoProgress(nfd("검"), "거미")).toBe(3 / 4);
    expect(jamoProgress(nfd("거미"), "거미")).toBe(1);
    expect(jamoProgress(nfd("와"), "와플")).toBe(3 / 6);
    expect(jamoProgress(nfd("거무"), "거미")).toBe(0);
  });

  it("NFD 로 저장된 단어도 NFC 입력과 맞는다", () => {
    expect(jamoProgress("거", "거미".normalize("NFD"))).toBe(2 / 4);
    expect(candidateWords("거", ["거미".normalize("NFD"), "고래"])).toHaveLength(1);
  });

  it("분해 정규화(NFD/NFKD)는 쓰지 않고 NFC 로만 합친다", () => {
    const src = readFileSync(join(__dirname, "progress.ts"), "utf8");
    expect(src).toMatch(/normalize\("NFC"\)/);
    expect(src).not.toMatch(/normalize\("NFK?D"\)/);
  });
});

describe("후보 단어(candidateWords)", () => {
  const words = ["거미", "고래", "사과"];
  it("입력이 자모 접두인 단어들", () => {
    expect(candidateWords("ㄱ", words)).toEqual(["거미", "고래"]);
    expect(candidateWords("거", words)).toEqual(["거미"]);
    expect(candidateWords("", words)).toEqual([]);
    expect(candidateWords("ㅋ", words)).toEqual([]);
  });
});

describe("목표 고정(lockTarget)", () => {
  const words = ["거미", "고래", "사과"];
  it("후보가 1개로 좁혀질 때만 고정, 2개 이상이면 아직 정하지 않는다", () => {
    expect(lockTarget(null, "ㄱ", words)).toBeNull();
    expect(lockTarget(null, "거", words)).toBe("거미");
    expect(lockTarget(null, "ㅅ", words)).toBe("사과");
  });

  it("히스테리시스: 고정한 단어와 아직 맞으면 후보가 다시 늘어도 유지(지터 방지)", () => {
    expect(lockTarget("거미", "ㄱ", words)).toBe("거미");
    expect(lockTarget("고래", "ㄱ", words)).toBe("고래");
  });

  it("고정 단어에서 벗어나면 다시 고른다(틀림·지움·사라진 단어)", () => {
    expect(lockTarget("거미", "고", words)).toBe("고래");
    expect(lockTarget("거미", "ㅋ", words)).toBeNull();
    expect(lockTarget("거미", "", words)).toBeNull();
    expect(lockTarget("거미", "ㄱ", ["고래", "사과"])).toBe("고래");
  });
});
