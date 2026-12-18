import { describe, expect, it } from "vitest";
import { createDuelState, duelReducer, type DuelAction, type DuelState } from "./machine";
import { COUNTDOWN_MS, type DuelEvent, type PresenceMeta } from "./protocol";
import { ROUNDS_TO_WIN } from "./series";
import type { ScoreSide, SlipCard } from "./view";
import {
  CARD_SIZE,
  buildCardModel,
  cardAlt,
  cardFileName,
  cardModelFromState,
  cardShareText,
  cleanCardText,
  escapeXml,
  fitText,
  shareMethod,
  isAbortError,
  type CardModel,
} from "./card";

/* ------------------------------------------------------------------ 도우미 */

const side = (over: Partial<ScoreSide> = {}): ScoreSide => ({
  playerId: "a",
  name: "철수",
  isMe: true,
  wins: 2,
  marks: [],
  character: "mieum",
  ...over,
});

const SIDES: ScoreSide[] = [side(), side({ playerId: "b", name: "영희", isMe: false, wins: 1, character: "siot" })];

const slipCard = (playerId: string, over: Partial<SlipCard> = {}): SlipCard => ({
  playerId,
  name: playerId,
  isMe: playerId === "a",
  status: "clean",
  ...over,
});

const HANYEONG: SlipCard = slipCard("a", {
  status: "slip",
  slip: { kind: "hanyeong", typed: "dkssud", expected: "안녕", converted: "안녕" },
  label: "한영키의 배신",
});
const WORD: SlipCard = slipCard("b", { status: "slip", slip: { kind: "word", typed: "하세여", expected: "하세요" }, label: "손가락이 미끄러진 순간" });

const win = { kind: "win", winnerId: "a", byForfeit: false } as const;

const model = (over: { includeSlips?: boolean; slips?: SlipCard[]; sides?: ScoreSide[] } = {}): CardModel =>
  buildCardModel({ sides: over.sides ?? SIDES, outcome: win, slips: over.slips ?? [HANYEONG, WORD], includeSlips: over.includeSlips ?? true });

/** 글자 하나 = 크기(px) 만큼 폭이라고 치는 가짜 측정 */
const measure = (text: string, size: number) => Array.from(text).length * size;

/* ------------------------------------------------------------------ */

describe("CARD_SIZE", () => {
  it("휴대폰에서 보기 좋은 세로 4:5", () => {
    expect(CARD_SIZE).toEqual({ width: 1080, height: 1350 });
  });
});

describe("escapeXml (SVG 글자에 넣을 사용자 입력)", () => {
  it("& < > \" ' 를 모두 바꾼다", () => {
    expect(escapeXml(`<script>alert("x")</script> & 'y'`)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &apos;y&apos;");
  });
  it("& 를 먼저 바꿔 두 번 바뀌지 않는다", () => {
    expect(escapeXml("&lt;")).toBe("&amp;lt;");
  });
  it("평범한 한글·빈 문자열은 그대로", () => {
    expect(escapeXml("안녕 철수")).toBe("안녕 철수");
    expect(escapeXml("")).toBe("");
  });
  it("XML 에 못 쓰는 제어 문자는 뺀다", () => {
    expect(escapeXml("a\u0000b\u0008c")).toBe("abc");
  });
});

describe("cleanCardText", () => {
  it("제어·방향 바꾸기 문자를 빼고 공백을 하나로", () => {
    expect(cleanCardText("  철\u202E수\n\t님  ")).toBe("철수 님");
  });
  it("빈 입력은 빈 문자열", () => {
    expect(cleanCardText("")).toBe("");
    expect(cleanCardText("\u0000 \u200B")).toBe("");
  });
});

describe("fitText (재서 맞추기)", () => {
  it("가장 큰 크기에 들어가면 그대로", () => {
    expect(fitText("철수", { maxWidth: 100, sizes: [40, 30], measure })).toEqual({ text: "철수", size: 40, truncated: false });
  });
  it("안 들어가면 다음 크기로 줄인다", () => {
    expect(fitText("철수영희", { maxWidth: 130, sizes: [40, 30], measure })).toEqual({ text: "철수영희", size: 30, truncated: false });
  });
  it("가장 작은 크기에도 안 들어가면 말줄임", () => {
    const fit = fitText("가나다라마바사", { maxWidth: 100, sizes: [40, 20], measure });
    expect(fit).toEqual({ text: "가나다라…", size: 20, truncated: true });
    expect(measure(fit.text, fit.size)).toBeLessThanOrEqual(100);
  });
  it("이모지·결합 문자를 반으로 자르지 않는다(코드 포인트 단위)", () => {
    const fit = fitText("😀😀😀😀", { maxWidth: 60, sizes: [20], measure });
    expect(fit.text).toBe("😀😀…");
  });
  it("말줄임표조차 안 들어가면 빈 문자열", () => {
    expect(fitText("가나다", { maxWidth: 5, sizes: [20], measure }).text).toBe("");
  });
  it("빈 입력", () => {
    expect(fitText("", { maxWidth: 100, sizes: [40, 30], measure })).toEqual({ text: "", size: 40, truncated: false });
  });
  it("크기 목록이 비면 오류 대신 기본 크기", () => {
    expect(fitText("가", { maxWidth: 100, sizes: [], measure }).size).toBeGreaterThan(0);
  });
});

describe("buildCardModel", () => {
  it("제목·5판 3선승·점수(나 먼저)·주소", () => {
    const m = model();
    expect(m.title).toBe("키배온");
    expect(m.caption).toBe("맞대결 · 5판 3선승");
    expect(m.score).toBe("2 : 1");
    expect(m.footer).toBe("kibaeon.com");
  });

  it("'1:1' 을 어디에도 쓰지 않는다", () => {
    const m = model({ sides: [side({ wins: 1 }), side({ playerId: "b", name: "영희", isMe: false, wins: 1 })] });
    expect(JSON.stringify(m)).not.toMatch(/1:1/);
    expect(cardShareText(m)).not.toMatch(/1:1/);
  });

  it("이긴 사람은 win, 진 사람은 lose 자세", () => {
    expect(model().players.map((p) => [p.name, p.pose, p.verdict])).toEqual([
      ["철수", "win", "이겼어요"],
      ["영희", "lose", "잘 싸웠어요"],
    ]);
  });

  it("승부가 안 났으면 둘 다 가만히", () => {
    const m = buildCardModel({ sides: SIDES, outcome: { kind: "none" }, slips: [], includeSlips: true });
    expect(m.players.map((p) => p.pose)).toEqual(["idle", "idle"]);
  });

  it("캐릭터는 각자 고른 것", () => {
    expect(model().players.map((p) => p.character)).toEqual(["mieum", "siot"]);
  });

  it("이름은 방 안 표시 이름을 그대로(위험 문자만 뺀다)", () => {
    const m = model({ sides: [side({ name: "철수\u202E(2)" }), SIDES[1]] });
    expect(m.players[0].name).toBe("철수(2)");
  });

  it("오타 포함: 종류 이름 + 친 글자 → 치려던 글자(한영은 바꾼 글자)", () => {
    const m = model();
    expect(m.slipsShown).toBe(true);
    expect(m.players[0].slip).toEqual({ kind: "slip", label: "한영키의 배신", typed: "dkssud", intended: "안녕", latin: true });
    expect(m.players[1].slip).toEqual({ kind: "slip", label: "손가락이 미끄러진 순간", typed: "하세여", intended: "하세요", latin: false });
  });

  it("한영 실수라도 바꾼 글자가 없으면 치려던 글자", () => {
    const card = slipCard("a", { status: "slip", slip: { kind: "hanyeong", typed: "dk", expected: "안" }, label: "한영키의 배신" });
    expect(model({ slips: [card, WORD] }).players[0].slip).toMatchObject({ intended: "안" });
  });

  it("오타가 없으면 깔끔했어요, 나간 사람은 남은 장면 없음", () => {
    const m = model({ slips: [slipCard("a"), slipCard("b", { status: "gone" })] });
    expect(m.players[0].slip).toEqual({ kind: "note", text: "깔끔했어요" });
    expect(m.players[1].slip).toEqual({ kind: "note", text: "남은 장면이 없어요" });
  });

  it("오타 빼고 공유: 오타 글자가 카드 어디에도 남지 않고 중립 문구 하나", () => {
    const m = model({ includeSlips: false });
    expect(m.slipsShown).toBe(false);
    expect(m.players.every((p) => p.slip === null)).toBe(true);
    expect(m.neutralLine).toBeTruthy();
    const all = JSON.stringify(m);
    for (const s of ["dkssud", "하세여", "한영키의 배신"]) expect(all).not.toContain(s);
  });

  it("오타 글자의 위험 문자도 뺀다", () => {
    const card = slipCard("b", { status: "slip", slip: { kind: "word", typed: "하\u0007세\u2066여", expected: "하세요" }, label: "손가락이 미끄러진 순간" });
    expect(model({ slips: [HANYEONG, card] }).players[1].slip).toMatchObject({ typed: "하세여" });
  });

  it("슬립이 없는 사람(목록에 없음)도 깔끔으로", () => {
    expect(model({ slips: [] }).players.map((p) => p.slip)).toEqual([
      { kind: "note", text: "깔끔했어요" },
      { kind: "note", text: "깔끔했어요" },
    ]);
  });

  it("아직 기다리는 중이면 빈칸(카드는 다 온 뒤에 만든다)", () => {
    expect(model({ slips: [slipCard("a", { status: "pending" }), WORD] }).players[0].slip).toEqual({ kind: "note", text: "" });
  });
});

describe("공유 문구·파일 이름·대체 글", () => {
  it("짧고 따뜻한 공유 문구, 점수 포함", () => {
    expect(cardShareText(model())).toBe("키배온 맞대결 2 : 1 — 같이 타자 대결해요");
  });
  it("파일 이름은 점수로", () => {
    expect(cardFileName(model())).toBe("kibaeon-2-1.png");
  });
  it("대체 글은 이름·점수·승자를 요약", () => {
    expect(cardAlt(model())).toBe("키배온 맞대결 결과 카드: 철수 2 : 1 영희, 철수 님 승리");
  });
  it("승부가 안 났으면 승자 없이", () => {
    const m = buildCardModel({ sides: SIDES, outcome: { kind: "none" }, slips: [], includeSlips: true });
    expect(cardAlt(m)).toBe("키배온 맞대결 결과 카드: 철수 2 : 1 영희");
  });
  it("오타가 있으면 대체 글에도 장면을 담는다(빼면 안 담는다)", () => {
    expect(cardAlt(model(), true)).toContain("dkssud → 안녕");
    expect(cardAlt(model({ includeSlips: false }), true)).not.toContain("dkssud");
  });
});

describe("shareMethod (공유 방법 고르기)", () => {
  it("파일 공유가 되면 파일", () => {
    expect(shareMethod({ canShare: true, canShareFiles: true })).toBe("files");
  });
  it("공유는 되지만 파일은 안 되면 글+주소", () => {
    expect(shareMethod({ canShare: true, canShareFiles: false })).toBe("text");
  });
  it("공유가 없으면 이미지 저장", () => {
    expect(shareMethod({ canShare: false, canShareFiles: false })).toBe("download");
    expect(shareMethod({ canShare: false, canShareFiles: true })).toBe("download");
  });
});

describe("isAbortError (사용자가 공유 창을 닫음)", () => {
  it("AbortError 만 참", () => {
    expect(isAbortError(new DOMException("x", "AbortError"))).toBe(true);
    expect(isAbortError({ name: "AbortError" })).toBe(true);
    expect(isAbortError(new Error("x"))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError("AbortError")).toBe(false);
  });
});

/* ------------------------------------------------------------------ 상태에서 */

const A: PresenceMeta = { playerId: "aaaa-1111", nickname: "철수", ready: false, joinedAt: 100, round: 0, character: "ieung" };
const B: PresenceMeta = { playerId: "bbbb-2222", nickname: "철수", ready: false, joinedAt: 200, round: 0 };
const run = (state: DuelState, ...actions: DuelAction[]) => actions.reduce(duelReducer, state);
const ev = (event: DuelEvent, now = 0): DuelAction => ({ type: "event", event, now });
const start = (round: number, startAt: number): DuelAction =>
  ev({ type: "start", playerId: A.playerId, round, sentenceId: 3 + round, startAt }, startAt - COUNTDOWN_MS);
const finish = (playerId: string, round: number, timeMs: number, now: number): DuelAction =>
  ev({ type: "finish", playerId, round, wpm: 300, accuracy: 95, timeMs }, now);

/** B 시점: A 가 다 이겨 시리즈가 끝남 */
const finishedForB = () => {
  let s = run(createDuelState(B.playerId), { type: "presence", members: [A, B], now: 0 });
  for (let i = 0; i < ROUNDS_TO_WIN; i++) {
    const at = 10_000 + 30_000 * i;
    s = run(s, start(s.phase === "lobby" ? 0 : s.round + 1, at), { type: "tick", now: at });
    s = run(s, finish(A.playerId, s.round, 5000, at + 5000), finish(B.playerId, s.round, 6000, at + 6000));
  }
  return s;
};

describe("cardModelFromState", () => {
  it("내 시점(나 먼저)의 점수·같은 이름 구분·고른 캐릭터·자세", () => {
    const s = finishedForB();
    expect(s.phase).toBe("finished");
    const m = cardModelFromState(s, true, true);
    expect(m.score).toBe(`0 : ${ROUNDS_TO_WIN}`);
    expect(m.players.map((p) => [p.name, p.pose, p.character])).toEqual([
      ["철수(2)", "lose", "mieum"],
      ["철수", "win", "ieung"],
    ]);
  });
  it("받은 오타가 카드에 들어가고, 빼면 사라진다", () => {
    let s = finishedForB();
    s = run(s, ev({ type: "slip", playerId: A.playerId, round: s.round, kind: "word", typed: "하세여", expected: "하세요" }));
    expect(cardModelFromState(s, true, true).players[1].slip).toMatchObject({ typed: "하세여" });
    expect(cardModelFromState(s, true, false).players[1].slip).toBeNull();
  });
});
