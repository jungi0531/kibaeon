import { describe, expect, it } from "vitest";
import { CHO, JONG, JUNG, SYLLABLE_BASE, isHangulSyllable } from "@/lib/hangul";
import { IDIOMS, IDIOM_WORDS, idiomMeaning, idiomsByPack, idiomsForPack, parseIdiomReadings } from "./idioms";
import { ALL_BATTERY_WORDS } from "@/lib/battery/words";

/** 기존 288개 가운데 몇 개(보존 확인용 표본: 단어와 뜻이 글자 그대로 유지되어야 함) */
const PRESERVED_SAMPLE: readonly (readonly [string, string])[] = [
  ["일석이조", "한 가지 일을 하여 두 가지 이익을 함께 얻음"],
  ["전화위복", "불행한 일이 바뀌어 오히려 복이 됨"],
  ["새옹지마", "인생의 길흉화복은 쉽게 판단하기 어려움"],
  ["부화뇌동", "줏대 없이 남의 의견에 따라 움직임"],
  ["감구지회", "옛일을 돌이켜 생각하며 느끼는 감회"],
  ["청천백일", "한낮의 맑은 하늘처럼 떳떳하고 숨김이 없음"],
];

const ADDED = [
  "구우일모", "조족지혈", "임갈굴정", "와각지쟁", "절차탁마", "후생가외", "고육지책", "막역지우", "견문발검", "설왕설래",
  "이율배반", "적소성대", "지란지교", "함구무언", "단금지교", "동량지재", "명경지수", "삼순구식", "어불성설", "오합지졸",
  "중언부언", "파란만장", "망양보뢰", "견강부회", "금의환향", "기고만장", "난공불락", "수수방관", "각주구검", "교언영색",
  "다기망양", "등고자비", "반포지효", "발본색원", "근묵자흑", "누란지위", "혼정신성", "이전투구", "읍참마속", "견마지로",
  "망운지정", "금지옥엽", "마중지봉", "사분오열",
];

type ExceptionKind = "두음법칙" | "열율" | "다음자";

/**
 * 음(eum)이 단어 글자와 다른 경우의 전체 목록. 음은 한자의 대표음(본음)으로 적고,
 * 단어 표기에서 소리가 바뀌는 자리만 여기에 적는다. 목록은 실제 불일치와 정확히 같아야 한다(최소·완전).
 * - 두음법칙: 한글 맞춤법 제10~12항. ㄹ→ㄴ(ㅏ,ㅐ,ㅗ,ㅚ,ㅜ,ㅡ 앞), ㄹ→ㅇ·ㄴ→ㅇ(ㅣ,ㅑ,ㅕ,ㅛ,ㅠ,ㅖ 앞).
 *   단어 첫머리뿐 아니라 합성어 뒷말 첫머리(낙화+유수, 일거+양득)에도 적용된다.
 * - 열율: 제11항 붙임1. 모음이나 ㄴ 받침 뒤의 '렬, 률'은 '열, 율'로 적는다.
 * - 다음자: 한 글자가 여러 음을 가지는 경우. 不은 ㄷ·ㅈ 앞에서 '부'로 읽는다.
 */
const EUM_EXCEPTIONS: readonly { word: string; index: number; eum: string; kind: ExceptionKind }[] = [
  { word: "진퇴양난", index: 2, eum: "량", kind: "두음법칙" },
  { word: "용호상박", index: 0, eum: "룡", kind: "두음법칙" },
  { word: "임기응변", index: 0, eum: "림", kind: "두음법칙" },
  { word: "감언이설", index: 2, eum: "리", kind: "두음법칙" },
  { word: "노심초사", index: 0, eum: "로", kind: "두음법칙" },
  { word: "부화뇌동", index: 2, eum: "뢰", kind: "두음법칙" },
  { word: "사상누각", index: 2, eum: "루", kind: "두음법칙" },
  { word: "오비이락", index: 2, eum: "리", kind: "두음법칙" },
  { word: "용두사미", index: 0, eum: "룡", kind: "두음법칙" },
  { word: "유방백세", index: 0, eum: "류", kind: "두음법칙" },
  { word: "유유상종", index: 0, eum: "류", kind: "두음법칙" },
  { word: "유유상종", index: 1, eum: "류", kind: "두음법칙" },
  { word: "음풍농월", index: 2, eum: "롱", kind: "두음법칙" },
  { word: "이판사판", index: 0, eum: "리", kind: "두음법칙" },
  { word: "일거양득", index: 2, eum: "량", kind: "두음법칙" },
  { word: "일도양단", index: 2, eum: "량", kind: "두음법칙" },
  { word: "일목요연", index: 2, eum: "료", kind: "두음법칙" },
  { word: "입신양명", index: 0, eum: "립", kind: "두음법칙" },
  { word: "추풍낙엽", index: 2, eum: "락", kind: "두음법칙" },
  { word: "쾌도난마", index: 2, eum: "란", kind: "두음법칙" },
  { word: "현모양처", index: 2, eum: "량", kind: "두음법칙" },
  { word: "안빈낙도", index: 2, eum: "락", kind: "두음법칙" },
  { word: "연전연승", index: 0, eum: "련", kind: "두음법칙" },
  { word: "연전연승", index: 2, eum: "련", kind: "두음법칙" },
  { word: "천진난만", index: 2, eum: "란", kind: "두음법칙" },
  { word: "낙화유수", index: 0, eum: "락", kind: "두음법칙" },
  { word: "낙화유수", index: 2, eum: "류", kind: "두음법칙" },
  { word: "임갈굴정", index: 0, eum: "림", kind: "두음법칙" },
  { word: "교언영색", index: 2, eum: "령", kind: "두음법칙" },
  { word: "누란지위", index: 0, eum: "루", kind: "두음법칙" },
  { word: "이전투구", index: 0, eum: "니", kind: "두음법칙" },
  { word: "이율배반", index: 1, eum: "률", kind: "열율" },
  { word: "사분오열", index: 3, eum: "렬", kind: "열율" },
  { word: "중과부적", index: 2, eum: "불", kind: "다음자" },
  { word: "표리부동", index: 2, eum: "불", kind: "다음자" },
  { word: "화이부동", index: 2, eum: "불", kind: "다음자" },
];

/** 다음자 예외에서 허용하는 (한자, 대표음, 단어 속 음) */
const POLYPHONES: readonly { hanja: string; eum: string; read: string }[] = [{ hanja: "不", eum: "불", read: "부" }];

/** 같은 한자가 서로 다른 음으로 적혀도 되는 글자(뜻에 따라 음이 바뀌는 다음자) */
const MULTI_EUM_HANJA: ReadonlyMap<string, readonly string[]> = new Map([["塞", ["새", "색"]]]);

const IOTIZED = new Set(["ㅣ", "ㅑ", "ㅕ", "ㅛ", "ㅠ", "ㅖ"]);

const split = (syllable: string): { cho: string; jung: string; jong: string } => {
  const code = syllable.charCodeAt(0) - SYLLABLE_BASE;
  return { cho: CHO[Math.floor(code / 588)], jung: JUNG[Math.floor((code % 588) / 28)], jong: JONG[code % 28] };
};

/** 두음법칙을 적용한 첫소리. 적용 대상이 아니면 null */
const applyDueum = (eum: string): string | null => {
  const { cho, jung, jong } = split(eum);
  let next: string | null = null;
  if (cho === "ㄹ") next = IOTIZED.has(jung) ? "ㅇ" : "ㄴ";
  else if (cho === "ㄴ" && IOTIZED.has(jung)) next = "ㅇ";
  if (next === null) return null;
  const code = SYLLABLE_BASE + CHO.indexOf(next) * 588 + JUNG.indexOf(jung) * 28 + JONG.indexOf(jong);
  return String.fromCharCode(code);
};

const applyYeolyul = (eum: string): string | null => (eum === "렬" ? "열" : eum === "률" ? "율" : null);

const isVowelOrNieunEnding = (syllable: string): boolean => {
  const { jong } = split(syllable);
  return jong === "" || jong === "ㄴ";
};

const exceptionKey = (word: string, index: number) => `${word}#${index}`;

describe("공용 사자성어·뜻 데이터", () => {
  it("320~345개이고 IDIOM_WORDS 는 IDIOMS 의 단어 목록", () => {
    expect(IDIOMS.length).toBeGreaterThanOrEqual(320);
    expect(IDIOMS.length).toBeLessThanOrEqual(345);
    expect(IDIOM_WORDS).toEqual(IDIOMS.map((e) => e.word));
  });

  it("기존 288개를 앞에 그대로 두고 새 성어를 뒤에 덧붙임", () => {
    expect(IDIOMS.slice(288).map((e) => e.word)).toEqual(ADDED);
    for (const [word, meaning] of PRESERVED_SAMPLE) expect(idiomMeaning(word), word).toBe(meaning);
  });

  it("모든 단어는 순수 한글 완성형 4글자", () => {
    for (const { word } of IDIOMS) {
      const chars = Array.from(word);
      expect(chars, word).toHaveLength(4);
      expect(chars.every(isHangulSyllable), word).toBe(true);
    }
  });

  it("뜻은 비어 있지 않고 공백 포함 6~50자, 정답 단어를 그대로 노출하지 않음", () => {
    for (const { word, meaning } of IDIOMS) {
      expect(meaning.trim().length, word).toBeGreaterThan(0);
      expect(meaning, word).toBe(meaning.trim());
      const len = Array.from(meaning).length;
      expect(len, word).toBeGreaterThanOrEqual(6);
      expect(len, word).toBeLessThanOrEqual(50);
      expect(meaning.includes(word), word).toBe(false);
      expect(meaning, word).toMatch(/^[가-힣\s,.]+$/);
    }
  });

  it("망양보뢰는 '늦지 않음·만회'의 긍정 뜻(사후약방문과 반대)", () => {
    const meaning = idiomMeaning("망양보뢰");
    expect(meaning).toMatch(/늦지 않|만회/);
    expect(meaning).not.toContain("소용없");
  });

  it("단어 중복 없음, 한자 표기 중복 없음", () => {
    expect(new Set(IDIOM_WORDS).size).toBe(IDIOM_WORDS.length);
    expect(new Set(IDIOMS.map((e) => e.hanja)).size).toBe(IDIOMS.length);
  });

  it("기존 배터리 사자성어를 모두 포함", () => {
    const before = ["일석이조", "전화위복", "금상첨화", "유비무환", "새옹지마", "사필귀정", "청출어람", "와신상담", "탁상공론", "마이동풍"];
    for (const w of before) expect(IDIOM_WORDS, w).toContain(w);
  });

  it("일상 단어와 합쳐도 중복·접두어 충돌 없음", () => {
    expect(new Set(ALL_BATTERY_WORDS).size).toBe(ALL_BATTERY_WORDS.length);
    for (const a of ALL_BATTERY_WORDS) {
      for (const b of ALL_BATTERY_WORDS) if (a !== b) expect(b.startsWith(a), `${a} → ${b}`).toBe(false);
    }
  });

  it("idiomMeaning: 단어로 뜻을 찾고 없으면 undefined", () => {
    expect(idiomMeaning("일석이조")).toBe(IDIOMS.find((e) => e.word === "일석이조")?.meaning);
    expect(idiomMeaning("없는성어")).toBeUndefined();
    expect(idiomMeaning("")).toBeUndefined();
  });
});

describe("한자 표기", () => {
  it("모든 hanja 는 한중일 통합 한자(U+4E00~U+9FFF) 정확히 4자 — 호환 한자·공백 없음", () => {
    for (const { word, hanja } of IDIOMS) expect(hanja, word).toMatch(/^[\u4E00-\u9FFF]{4}$/);
  });

  it("같은 한자는 어느 성어에서나 같은 음 (다음자 塞만 예외)", () => {
    const seen = new Map<string, Set<string>>();
    for (const { hanja, eumhun } of IDIOMS) {
      Array.from(hanja).forEach((ch, i) => {
        const set = seen.get(ch) ?? new Set<string>();
        set.add(eumhun[i].eum);
        seen.set(ch, set);
      });
    }
    for (const [ch, eums] of seen) {
      const allowed = MULTI_EUM_HANJA.get(ch);
      if (allowed) expect([...eums].every((e) => allowed.includes(e)), ch).toBe(true);
      else expect([...eums], ch).toHaveLength(1);
    }
    for (const [ch, allowed] of MULTI_EUM_HANJA) expect([...(seen.get(ch) ?? [])].sort(), ch).toEqual([...allowed].sort());
  });

  it("헷갈리기 쉬운 동음 한자 표본", () => {
    const byWord = new Map(IDIOMS.map((e) => [e.word, e.hanja]));
    expect(byWord.get("일석이조")).toBe("一石二鳥");
    expect(byWord.get("이심전심")).toBe("以心傳心");
    expect(byWord.get("이구동성")).toBe("異口同聲");
    expect(byWord.get("사필귀정")).toBe("事必歸正");
    expect(byWord.get("사면초가")).toBe("四面楚歌");
    expect(byWord.get("고진감래")).toBe("苦盡甘來");
    expect(byWord.get("자업자득")).toBe("自業自得");
    expect(byWord.get("상전벽해")).toBe("桑田碧海");
    expect(byWord.get("기사회생")).toBe("起死回生");
    expect(byWord.get("심사숙고")).toBe("深思熟考");
  });
});

describe("음훈", () => {
  it("모든 eumhun 은 4칸, 훈·음은 공백 없는 한글이고 훈은 1~6자, 음은 한 음절", () => {
    for (const { word, eumhun } of IDIOMS) {
      expect(eumhun, word).toHaveLength(4);
      for (const { hun, eum } of eumhun) {
        expect(hun, word).toMatch(/^[가-힣]{1,6}$/);
        expect(Array.from(hun).length, `${word} ${hun}`).toBeLessThanOrEqual(6);
        expect(eum, word).toMatch(/^[가-힣]$/);
      }
    }
  });

  it("음은 단어 글자와 같고, 다른 곳은 예외 목록과 정확히 일치(최소·완전)", () => {
    const actual = new Map<string, string>();
    for (const { word, eumhun } of IDIOMS) {
      eumhun.forEach(({ eum }, i) => {
        if (eum !== word[i]) actual.set(exceptionKey(word, i), eum);
      });
    }
    const listed = new Map(EUM_EXCEPTIONS.map((x) => [exceptionKey(x.word, x.index), x.eum]));
    expect(listed.size, "예외 목록 중복").toBe(EUM_EXCEPTIONS.length);
    expect(Object.fromEntries(actual)).toEqual(Object.fromEntries(listed));
  });

  it("예외 목록의 각 항목은 규칙에 맞음", () => {
    for (const x of EUM_EXCEPTIONS) {
      const read = x.word[x.index];
      const label = `${x.word}[${x.index}] ${x.eum}→${read}`;
      if (x.kind === "두음법칙") {
        expect(applyDueum(x.eum), label).toBe(read);
      } else if (x.kind === "열율") {
        expect(x.index, label).toBeGreaterThan(0);
        expect(isVowelOrNieunEnding(x.word[x.index - 1]), label).toBe(true);
        expect(applyYeolyul(x.eum), label).toBe(read);
      } else {
        const hanja = IDIOMS.find((e) => e.word === x.word)?.hanja[x.index];
        expect(POLYPHONES.some((p) => p.hanja === hanja && p.eum === x.eum && p.read === read), label).toBe(true);
      }
    }
  });

  it("두음법칙 판정 함수 자체 확인", () => {
    expect(applyDueum("량")).toBe("양");
    expect(applyDueum("락")).toBe("낙");
    expect(applyDueum("뢰")).toBe("뇌");
    expect(applyDueum("니")).toBe("이");
    expect(applyDueum("너")).toBeNull();
    expect(applyDueum("가")).toBeNull();
    expect(applyYeolyul("률")).toBe("율");
    expect(applyYeolyul("력")).toBeNull();
  });
});

describe("parseIdiomReadings", () => {
  it("'훈 음/훈 음/훈 음/훈 음' 을 4칸 음훈으로 바꿈", () => {
    expect(parseIdiomReadings("한 일/돌 석/두 이/새 조")).toEqual([
      { hun: "한", eum: "일" },
      { hun: "돌", eum: "석" },
      { hun: "두", eum: "이" },
      { hun: "새", eum: "조" },
    ]);
  });

  it("칸 수가 4가 아니거나 훈·음이 비면 오류", () => {
    expect(() => parseIdiomReadings("")).toThrow();
    expect(() => parseIdiomReadings("한 일/돌 석/두 이")).toThrow();
    expect(() => parseIdiomReadings("한 일/돌 석/두 이/새 조/더 더")).toThrow();
    expect(() => parseIdiomReadings("한 일/돌석/두 이/새 조")).toThrow();
    expect(() => parseIdiomReadings("한 일/돌  석/두 이/새 조")).toThrow();
    expect(() => parseIdiomReadings(" 한 일/돌 석/두 이/새 조")).toThrow();
  });
});

describe("분류(tier)와 팩", () => {
  it("모든 항목은 basic 또는 kbs", () => {
    for (const { word, tier } of IDIOMS) expect(["basic", "kbs"], word).toContain(tier);
  });

  it("basic 60개 이상, kbs 140개 이상", () => {
    expect(idiomsForPack("basic").length).toBeGreaterThanOrEqual(60);
    expect(idiomsForPack("kbs").length).toBeGreaterThanOrEqual(140);
  });

  it("idiomsForPack: all 은 전체, 나머지는 tier 로 거른 것이고 합치면 전체", () => {
    expect(idiomsForPack("all")).toEqual(IDIOMS);
    expect(idiomsForPack("kbs").every((e) => e.tier === "kbs")).toBe(true);
    expect(idiomsForPack("basic").every((e) => e.tier === "basic")).toBe(true);
    expect(idiomsForPack("kbs").length + idiomsForPack("basic").length).toBe(IDIOMS.length);
  });

  it("idiomsByPack 은 idiomsForPack 의 별칭", () => {
    expect(idiomsByPack).toBe(idiomsForPack);
  });

  it("대표 빈출 성어는 kbs", () => {
    const tierOf = new Map(IDIOMS.map((e) => [e.word, e.tier]));
    for (const w of ["각주구검", "교언영색", "와신상담", "견강부회", "절차탁마"]) expect(tierOf.get(w), w).toBe("kbs");
    for (const w of ["일석이조", "작심삼일", "동문서답"]) expect(tierOf.get(w), w).toBe("basic");
  });
});

import { idiomByWord } from "./idioms";

describe("idiomByWord", () => {
  it("단어로 한자·음훈·뜻을 찾는다", () => {
    const e = idiomByWord("일석이조");
    expect(e?.hanja).toBe("一石二鳥");
    expect(e?.eumhun.map((r) => r.hun + " " + r.eum)).toEqual(["한 일", "돌 석", "두 이", "새 조"]);
  });

  it("목록에 없거나 빈 단어는 undefined", () => {
    expect(idiomByWord("가나다라")).toBeUndefined();
    expect(idiomByWord("")).toBeUndefined();
  });
});
