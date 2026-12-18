import { describe, expect, it } from "vitest";
import {
  bestSeriesSlip,
  cleanSlipText,
  createSlipTracker,
  feedSlip,
  rankSlips,
  shareSlip,
  SLIP_TEXT_MAX,
  type Slip,
} from "./slips";

/** [입력값, 조합 중?] 순서대로 넣고 잡힌 오타를 돌려준다(시각은 넣은 순서) */
const replay = (target: string, snaps: readonly (readonly [string, boolean])[]): Slip[] =>
  snaps.reduce((t, [value, composing], i) => feedSlip(t, { value, composing, target, now: i + 1 }), createSlipTracker()).slips;

/** 조합 이벤트가 오는 브라우저: 마지막 글자는 조합 중, 확정 때 같은 값으로 한 번 더(compositionend) */
const ime = (...values: string[]): [string, boolean][] => values.map((v) => [v, true]);
const commit = (value: string): [string, boolean] => [value, false];
/** 조합 이벤트 없이 input 만 오는 모바일 IME: 중간 상태도 전부 composing=false */
const plain = (...values: string[]): [string, boolean][] => values.map((v) => [v, false]);

describe("feedSlip: 맞게 치면 절대 잡지 않는다", () => {
  it("IME 조합으로 '안녕 하세요'", () => {
    const snaps = [
      ...ime("ㅇ", "아", "안", "안ㄴ", "안녀", "안녕"),
      commit("안녕"),
      commit("안녕 "),
      ...ime("안녕 ㅎ", "안녕 하", "안녕 핫", "안녕 하세", "안녕 하셍", "안녕 하세요"),
      commit("안녕 하세요"),
    ];
    expect(replay("안녕 하세요", snaps)).toEqual([]);
  });

  it("조합 이벤트 없는 모바일(중간 상태가 모두 확정처럼 옴)", () => {
    expect(replay("안녕 하세요", plain("ㅇ", "아", "안", "안ㄴ", "안녀", "안녕", "안녕 ", "안녕 ㅎ", "안녕 하", "안녕 핫", "안녕 하세", "안녕 하셍", "안녕 하세요"))).toEqual([]);
  });

  it("받침 이동: 달 → 닭 → 달기", () => {
    expect(replay("달기 좋아", plain("ㄷ", "다", "달", "닭", "달기", "달기 "))).toEqual([]);
    expect(replay("달기 좋아", [...ime("ㄷ", "다", "달", "닭", "달기"), commit("달기"), commit("달기 ")])).toEqual([]);
  });

  it("없어요: 어 → 업 → 없 → 없ㅇ → 없어 → 없엉 → 없어요", () => {
    expect(replay("없어요 정말", plain("ㅇ", "어", "업", "없", "없ㅇ", "없어", "없엉", "없어요", "없어요 "))).toEqual([]);
  });

  it("쌍자음: ㄲ → 까 → 깣 → 까치", () => {
    expect(replay("까치 소리", plain("ㄲ", "까", "깣", "까치", "까치 "))).toEqual([]);
  });

  it("겹받침이 생겼다가 갈라짐: 안 → 앉 → 안자", () => {
    expect(replay("안자 있다", plain("ㅇ", "아", "안", "앉", "안자", "안자 "))).toEqual([]);
    expect(replay("앉아 있다", plain("ㅇ", "아", "안", "앉", "앉ㅇ", "앉아", "앉아 "))).toEqual([]);
  });

  it("끝의 덜 친 글자는 판정하지 않는다", () => {
    expect(replay("안녕 하세요", plain("안녕 ", "안녕 하", "안녕 핫"))).toEqual([]);
  });

  it("조합 중 지우기(닭 → 달)는 오타가 아니다", () => {
    expect(replay("달기", ime("ㄷ", "다", "달", "닭", "달"))).toEqual([]);
  });

  it("조합 없는 모바일에서 덜 친 글자를 지우는 것(안녀 → 안)도 오타가 아니다", () => {
    expect(replay("안녕", plain("안", "안녀", "안"))).toEqual([]);
    expect(replay("안녕 하세요", plain("안녕 하세", "안녕 하셍", "안녕 하세"))).toEqual([]);
  });

  it("맞게 친 것을 지우는 것은 오타가 아니다", () => {
    expect(replay("안녕 하세요", plain("안녕 하", "안녕 ", "안녕", ""))).toEqual([]);
  });

  it("조합 중인 값으로 지운 직후(직전이 조합 중)도 오타가 아니다", () => {
    expect(replay("안녕 하세요", [...ime("안녕 하세여"), commit("안녕 하세")])).toEqual([]);
  });
});

describe("feedSlip: (a) 틀린 단어 확정", () => {
  it("띄어쓰기로 확정한 단어가 목표와 다르면", () => {
    const slips = replay("안녕 하세요 반가워요", [...ime("안녕 하세여"), commit("안녕 하세여"), commit("안녕 하세여 ")]);
    expect(slips).toEqual([{ kind: "word", typed: "하세여", expected: "하세요", at: 3 }]);
  });

  it("조합 중에 띄어쓰기가 와도(composing) 다음 확정 때 따라잡는다", () => {
    const slips = replay("안녕 하세요 반가워요", [...ime("안녕 하세여 ", "안녕 하세여 ㅂ"), commit("안녕 하세여 바")]);
    expect(slips).toEqual([{ kind: "word", typed: "하세여", expected: "하세요", at: 3 }]);
  });

  it("같은 단어는 한 번만", () => {
    const slips = replay("가 나 다", plain("가 ", "가 너 ", "가 너 ㄷ", "가 너 다"));
    expect(slips.map((s) => s.typed)).toEqual(["너"]);
  });

  it("띄어쓰기를 지우고 고쳐 다시 확정하면 맞으니 더 잡지 않는다(지울 때 같은 장면도 겹쳐 담지 않음)", () => {
    const slips = replay("가 나 다", plain("가 너 ", "가 너", "가 ", "가 나", "가 나 "));
    expect(slips.map((s) => s.typed)).toEqual(["너"]);
  });

  it("띄어쓰기가 어긋나면 그 뒤 단어는 판정하지 않는다(엉뚱한 비교 방지)", () => {
    const slips = replay("천 리 길도 한 걸음", plain("천리 ", "천리 길도 ", "천리 길도 한 "));
    expect(slips.map((s) => [s.typed, s.expected])).toEqual([["천리", "천"]]);
  });

  it("빈 단어(연속 공백·맨 앞 공백)나 목표보다 많은 단어는 판정하지 않는다", () => {
    expect(replay("가 나", plain(" ", " 가 "))).toEqual([]);
    expect(replay("가 나", plain("가  ", "가  나 "))).toEqual([]);
    expect(replay("가 나", plain("가 나 ", "가 나 다 "))).toEqual([]);
  });
});

describe("feedSlip: (b) 한영키 실수", () => {
  it("한글 자리에 친 로마자 단어 → 두벌식 변환과 함께", () => {
    const slips = replay("안녕 하세요", plain("d", "dk", "dks", "dkss", "dkssu", "dkssud", "dkssud "));
    expect(slips).toEqual([{ kind: "hanyeong", typed: "dkssud", converted: "안녕", expected: "안녕", at: 7 }]);
  });

  it("그냥 영어처럼 보이면 한영 실수가 아니라 틀린 단어", () => {
    const slips = replay("안녕 하세요", plain("hello "));
    expect(slips).toEqual([{ kind: "word", typed: "hello", expected: "안녕", at: 1 }]);
  });

  it("치다가 알아채고 지워도 한영 실수로 남는다", () => {
    const slips = replay("안녕 하세요", plain("안녕 ", "안녕 g", "안녕 gk", "안녕 gkt", "안녕 gk", "안녕 g", "안녕 "));
    expect(slips).toEqual([{ kind: "hanyeong", typed: "gkt", converted: "핫", expected: "하세요", at: 5 }]);
  });
});

describe("feedSlip: (c) 지우기 직전의 틀린 글자", () => {
  it("확정된 틀린 글자를 지우면, 그 단어(친 것 → 칠 것)", () => {
    const slips = replay("안녕 하세요", [...ime("안녕 하세여"), commit("안녕 하세여"), commit("안녕 하세")]);
    expect(slips).toEqual([{ kind: "erased", typed: "하세여", expected: "하세요", at: 3 }]);
  });

  it("이어서 계속 지워도 한 번만, 다시 치고 또 틀려 지우면 또", () => {
    const slips = replay("가나다라", plain("가나더", "가나", "가", "가나", "가나다", "가나다러", "가나다"));
    expect(slips.map((s) => [s.kind, s.typed])).toEqual([
      ["erased", "가나더"],
      ["erased", "가나다러"],
    ]);
  });

  it("목표보다 길게 친 부분을 지워도", () => {
    expect(replay("가나", plain("가나다", "가나")).map((s) => s.typed)).toEqual(["가나다"]);
  });

  it("직전이 조합 중이었으면 잡지 않는다", () => {
    expect(replay("가나다", [["가나더", true], ["가나", false]])).toEqual([]);
  });

  it("지금이 조합 중이어도 잡지 않는다", () => {
    expect(replay("가나다", [["가나더", false], ["가나", true]])).toEqual([]);
  });
});

describe("feedSlip: 저장 문자열", () => {
  it(`${SLIP_TEXT_MAX}자까지만, 제어 문자는 뺀다`, () => {
    const long = "가".repeat(30);
    const slips = replay(`${"나".repeat(30)} 다`, plain(`${long} `));
    expect(Array.from(slips[0].typed)).toHaveLength(SLIP_TEXT_MAX);
    expect(Array.from(slips[0].expected)).toHaveLength(SLIP_TEXT_MAX);
  });

  it("cleanSlipText", () => {
    expect(cleanSlipText("가\u0000나\u001b다\u007f\u200e")).toBe("가나다");
    expect(cleanSlipText("  가나 ")).toBe("가나");
    expect(Array.from(cleanSlipText("😀".repeat(30)))).toHaveLength(SLIP_TEXT_MAX);
  });
});

const slip = (kind: Slip["kind"], typed: string, at: number): Slip =>
  kind === "hanyeong" ? { kind, typed, expected: "안녕", converted: "안녕", at } : { kind, typed, expected: "가", at };

describe("rankSlips", () => {
  it("없으면 null", () => {
    expect(rankSlips([])).toBeNull();
  });

  it("한영 실수가 먼저", () => {
    const best = rankSlips([slip("word", "아주아주긴단어", 1), slip("erased", "가", 2), slip("hanyeong", "dk", 3)]);
    expect(best?.kind).toBe("hanyeong");
  });

  it("그다음 가장 긴 틀린 단어(친 글자 수), 그다음 지운 글자", () => {
    expect(rankSlips([slip("erased", "가나다라마", 1), slip("word", "가", 2), slip("word", "가나", 3)])?.typed).toBe("가나");
    expect(rankSlips([slip("erased", "가", 1), slip("erased", "가나다", 2)])?.at).toBe(1);
  });

  it("같으면 먼저 나온 것", () => {
    expect(rankSlips([slip("word", "나나", 5), slip("word", "가가", 2)])?.at).toBe(2);
    expect(rankSlips([slip("hanyeong", "dkssud", 9), slip("hanyeong", "rk", 4)])?.at).toBe(4);
  });
});

describe("bestSeriesSlip", () => {
  it("이번 시리즈의 판들만 모아 하나를 고른다", () => {
    const byRound = new Map<number, Slip[]>([
      [3, [slip("hanyeong", "dk", 1)]], // 지난 시리즈
      [5, [slip("word", "가나", 2)]],
      [6, [slip("erased", "가", 3)]],
    ]);
    expect(bestSeriesSlip(byRound, [5, 6])?.typed).toBe("가나");
    expect(bestSeriesSlip(byRound, [])).toBeNull();
  });
});

describe("shareSlip", () => {
  it("없으면 none", () => {
    expect(shareSlip(null)).toEqual({ kind: "none" });
  });

  it("시각은 빼고 보낸다(한영만 변환을 싣는다)", () => {
    expect(shareSlip({ kind: "word", typed: "하세여", expected: "하세요", at: 3 })).toEqual({ kind: "word", typed: "하세여", expected: "하세요" });
    expect(shareSlip({ kind: "hanyeong", typed: "dkssud", expected: "안녕", converted: "안녕", at: 3 })).toEqual({
      kind: "hanyeong",
      typed: "dkssud",
      expected: "안녕",
      converted: "안녕",
    });
  });
});
