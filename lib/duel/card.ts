/**
 * 시리즈 결과 카드(공유용 그림)에 무엇을 어디에 쓸지 정하는 순수 함수.
 *
 * 그리기는 브라우저 캔버스(components/duel/result-card)가 한다: 페이지에 이미 불러온 웹폰트로 ctx.fillText 를 하므로
 * 한글 닉네임·오타가 두부(□)로 깨지지 않는다. 사용자 입력(닉네임·오타)은 SVG/HTML 문자열에 넣지 않지만,
 * 혹시 SVG 글자로 쓸 일이 있으면 escapeXml 을 거친다. 어느 쪽이든 cleanCardText 로 제어·방향 바꾸기 문자를 먼저 뺀다.
 * 오타는 이 브라우저 안에서만 그림이 되고, 사용자가 직접 공유할 때만 밖으로 나간다(서버·URL·로그로 보내지 않는다).
 */
import type { CharacterId } from "@/lib/characters";
import type { CharacterState } from "@/lib/character/pose";
import { SITE_HOST, SITE_NAME } from "@/lib/site/site";
import { seriesOutcome, type DuelState, type SeriesOutcome } from "./machine";
import { seriesLabel } from "./series";
import { stripUnsafeChars } from "./slips";
import { scoreSides, slipCards, type ScoreSide, type SlipCard } from "./view";

/**
 * 1080×1350(4:5 세로). 휴대폰 화면·메신저·인스타그램 피드에서 잘리지 않고 크게 보인다.
 * 가로형(1200×630)보다 두 캐릭터와 두 오타 장면을 위아래로 넉넉히 담을 수 있다.
 */
export const CARD_SIZE = { width: 1080, height: 1350 } as const;

/** 카드 색: globals.css 밝은 테마 토큰과 같은 값. 공유 그림은 다크 모드여도 언제나 밝은 종이 */
export const CARD_COLORS = {
  bg: "#f7f1e6",
  surface: "#fdf9f1",
  border: "#d9cab0",
  fg: "#3f3428",
  muted: "#84725d",
  accent: "#e8b86d",
  danger: "#c2410c",
  keySide: "#cdb68e",
} as const;

/* ------------------------------------------------------------------ 글자 다듬기 */

const XML_ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

/** SVG/XML 글자·속성에 넣을 문자열. XML 에 못 쓰는 제어 문자는 빼고 특수 문자는 바꾼다 */
export const escapeXml = (text: string): string =>
  text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/[&<>"']/g, (ch) => XML_ENTITIES[ch] ?? ch);

/** 카드에 쓸 글자: 줄바꿈·탭은 공백으로, 제어·서식(방향 바꾸기 등) 문자는 빼고 공백을 하나로 */
export const cleanCardText = (text: string): string =>
  stripUnsafeChars(text.replace(/[\t\n\r\v\f]/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/* ------------------------------------------------------------------ 재서 맞추기 */

export type MeasureText = (text: string, size: number) => number;

export interface FitOptions {
  maxWidth: number;
  /** 시도할 글자 크기(큰 것부터) */
  sizes: readonly number[];
  measure: MeasureText;
}

export interface FitResult {
  text: string;
  size: number;
  truncated: boolean;
}

const ELLIPSIS = "…";
const DEFAULT_SIZE = 32;

/** 큰 크기부터 들어가는 크기를 찾고, 가장 작은 크기에도 넘치면 코드 포인트 단위로 잘라 말줄임 */
export const fitText = (text: string, { maxWidth, sizes, measure }: FitOptions): FitResult => {
  const list = sizes.length > 0 ? sizes : [DEFAULT_SIZE];
  if (text === "") return { text, size: list[0], truncated: false };
  for (const size of list) if (measure(text, size) <= maxWidth) return { text, size, truncated: false };
  const size = list[list.length - 1];
  const chars = Array.from(text);
  for (let n = chars.length - 1; n > 0; n--) {
    const candidate = chars.slice(0, n).join("").trimEnd() + ELLIPSIS;
    if (measure(candidate, size) <= maxWidth) return { text: candidate, size, truncated: true };
  }
  return { text: "", size, truncated: true };
};

/* ------------------------------------------------------------------ 카드 모델 */

export type CardSlip =
  | { kind: "slip"; label: string; typed: string; intended: string; /** 친 글자가 로마자(한영 실수) → 고정폭 글꼴 */ latin: boolean }
  | { kind: "note"; text: string };

export interface CardPlayer {
  name: string;
  character: CharacterId;
  pose: Extract<CharacterState, "win" | "lose" | "idle">;
  wins: number;
  verdict: string;
  /** 오타 빼고 공유면 null */
  slip: CardSlip | null;
}

export interface CardModel {
  title: string;
  caption: string;
  /** "2 : 1" (나 먼저) */
  score: string;
  players: CardPlayer[];
  slipsShown: boolean;
  /** 오타를 뺐을 때 그 자리에 쓰는 한 줄 */
  neutralLine: string;
  footer: string;
  /** 대체 글용 승자 이름 */
  winnerName: string | null;
}

export const CLEAN_NOTE = "깔끔했어요";
const GONE_NOTE = "남은 장면이 없어요";
const NEUTRAL_LINE = "오타는 우리끼리 비밀이에요";

const cardSlip = (card: SlipCard | undefined): CardSlip => {
  if (!card || card.status === "clean") return { kind: "note", text: CLEAN_NOTE };
  if (card.status === "gone") return { kind: "note", text: GONE_NOTE };
  if (card.status === "pending" || !card.slip) return { kind: "note", text: "" };
  const { slip } = card;
  const hanyeong = slip.kind === "hanyeong";
  const typed = cleanCardText(slip.typed);
  const intended = cleanCardText(hanyeong && slip.converted ? slip.converted : slip.expected);
  if (!typed || !intended) return { kind: "note", text: CLEAN_NOTE };
  return { kind: "slip", label: cleanCardText(card.label ?? ""), typed, intended, latin: hanyeong };
};

const poseOf = (outcome: SeriesOutcome, playerId: string): CardPlayer["pose"] =>
  outcome.kind === "none" ? "idle" : outcome.winnerId === playerId ? "win" : "lose";

const VERDICT: Record<CardPlayer["pose"], string> = { win: "이겼어요", lose: "잘 싸웠어요", idle: "끝까지 달렸어요" };

export interface CardInput {
  /** 점수판 두 칸(나 먼저, 방 안 표시 이름) */
  sides: readonly ScoreSide[];
  outcome: SeriesOutcome;
  slips: readonly SlipCard[];
  includeSlips: boolean;
}

export const buildCardModel = ({ sides, outcome, slips, includeSlips }: CardInput): CardModel => {
  const players = sides.map((s): CardPlayer => {
    const pose = poseOf(outcome, s.playerId);
    return {
      name: cleanCardText(s.name),
      character: s.character,
      pose,
      wins: s.wins,
      verdict: VERDICT[pose],
      slip: includeSlips ? cardSlip(slips.find((c) => c.playerId === s.playerId)) : null,
    };
  });
  const winner = outcome.kind === "win" ? sides.find((s) => s.playerId === outcome.winnerId) : undefined;
  return {
    title: SITE_NAME,
    caption: `맞대결 · ${seriesLabel()}`,
    score: players.map((p) => p.wins).join(" : "),
    players,
    slipsShown: includeSlips,
    neutralLine: NEUTRAL_LINE,
    footer: SITE_HOST,
    winnerName: winner ? cleanCardText(winner.name) : null,
  };
};

/** 시리즈 결과 화면 상태 → 카드(내 시점, 나 먼저) */
export const cardModelFromState = (s: DuelState, waitedOut: boolean, includeSlips: boolean): CardModel =>
  buildCardModel({ sides: scoreSides(s), outcome: seriesOutcome(s), slips: slipCards(s, waitedOut), includeSlips });

/* ------------------------------------------------------------------ 공유 */

export const cardShareText = (m: CardModel): string => `${m.title} 맞대결 ${m.score} — 같이 타자 대결해요`;

export const cardFileName = (m: CardModel): string => `kibaeon-${m.players.map((p) => p.wins).join("-")}.png`;

const describeSlip = (slip: CardSlip | null): string | null => {
  if (!slip) return null;
  return slip.kind === "slip" ? `${slip.typed} → ${slip.intended}` : slip.text || null;
};

/** 미리보기 대체 글: 이름·점수·승자, detailed 면 오타 장면까지(뺐으면 안 담는다) */
export const cardAlt = (m: CardModel, detailed = false): string => {
  const [a, b] = m.players;
  const versus = a && b ? `${a.name} ${m.score} ${b.name}` : m.score;
  let text = `${m.title} 맞대결 결과 카드: ${versus}`;
  if (m.winnerName) text += `, ${m.winnerName} 님 승리`;
  if (detailed && m.slipsShown) {
    const scenes = m.players.flatMap((p) => {
      const d = describeSlip(p.slip);
      return d ? [`${p.name}: ${d}`] : [];
    });
    if (scenes.length > 0) text += `. 오타 명장면 — ${scenes.join(", ")}`;
  }
  return text;
};

export type ShareMethod = "files" | "text" | "download";

/** 파일 공유가 되면 그림째로, 공유만 되면 글+주소, 둘 다 없으면 이미지 저장 */
export const shareMethod = ({ canShare, canShareFiles }: { canShare: boolean; canShareFiles: boolean }): ShareMethod =>
  !canShare ? "download" : canShareFiles ? "files" : "text";

/** 사용자가 공유 창을 닫았을 때(조용히 넘어간다) */
export const isAbortError = (e: unknown): boolean =>
  typeof e === "object" && e !== null && "name" in e && e.name === "AbortError";
