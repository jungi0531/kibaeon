/**
 * 결과 카드를 캔버스에 그려 PNG 로 만든다(브라우저 전용).
 *
 * - 글자: 페이지가 이미 쓰는 next/font 글꼴(Gaegu·Noto Sans KR·Nanum Gothic Coding)로 ctx.fillText.
 *   한글 웹폰트는 unicode-range 조각으로 나뉘어 있어, 그릴 글자마다 document.fonts.load(글꼴, 글자)로 필요한 조각을
 *   먼저 받고 document.fonts.ready 를 기다린 뒤 그린다(안 그러면 두부 글자).
 * - 캐릭터: 글자 없는 정지 SVG 를 이미지로 읽어 drawImage(글꼴 필요 없음).
 * - 무엇을 어디에 쓸지는 lib/duel/card.ts(순수), 여기는 좌표와 붓질만.
 */
import { CARD_COLORS as C, CARD_SIZE, fitText, type CardModel, type CardPlayer, type CardSlip } from "@/lib/duel/card";
import { sketchRectPath, sketchRulePath } from "@/lib/ui/sketch-path";

const W = CARD_SIZE.width;
const H = CARD_SIZE.height;
const MARGIN = 48;
/** 두 칸의 가운데 x, 한 칸 글자 최대 폭 */
const COLS = [290, 790] as const;
const COL_WIDTH = 420;

/** 캐릭터 그림 크기(뷰박스 857×770 비율) */
const CHAR_W = 340;
const CHAR_H = Math.round((CHAR_W * 770) / 857);
const CHAR_TOP = 486;

const Y = {
  title: 176,
  caption: 236,
  ruleTop: 280,
  score: 448,
  name: 878,
  verdict: 924,
  ruleBottom: 968,
  slipHeading: 1036,
  slipLabel: 1098,
  slipTyped: 1152,
  slipIntended: 1210,
  neutral: 1140,
  footer: 1268,
} as const;

export interface CardFonts {
  hand: string;
  body: string;
  mono: string;
}

/** 페이지 글꼴 이름(next/font CSS 변수) → 캔버스 font 에 쓸 글꼴 목록 */
export const pageFonts = (): CardFonts => {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const sys = `"Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  const body = [v("--font-body"), sys].filter(Boolean).join(", ");
  return {
    hand: [v("--font-hand-kr"), body].filter(Boolean).join(", "),
    body,
    mono: [v("--font-code"), `ui-monospace, Menlo, monospace`].filter(Boolean).join(", "),
  };
};

type Family = keyof CardFonts;
type Ctx = CanvasRenderingContext2D;

const fontOf = (fonts: CardFonts, family: Family, weight: number, size: number) => `${weight} ${size}px ${fonts[family]}`;

/** 그릴 글자들(글꼴·글자)을 미리 받아 둔다. 실패해도 그리기는 계속(대체 글꼴) */
const loadFonts = async (fonts: CardFonts, model: CardModel): Promise<void> => {
  if (typeof document === "undefined" || !document.fonts) return;
  const all = [
    model.title,
    model.caption,
    model.score,
    model.footer,
    model.neutralLine,
    "오타 명장면 →…",
    ...model.players.flatMap((p) => [p.name, p.verdict, ...slipTexts(p.slip)]),
  ].join("");
  const jobs: Array<[Family, number]> = [
    ["hand", 700],
    ["body", 400],
    ["body", 700],
    ["mono", 700],
  ];
  await Promise.all(jobs.map(([family, weight]) => document.fonts.load(fontOf(fonts, family, weight, 40), all).catch(() => [])));
  await document.fonts.ready;
};

const slipTexts = (slip: CardSlip | null): string[] => (!slip ? [] : slip.kind === "slip" ? [slip.label, slip.typed, slip.intended] : [slip.text]);

/** 정지 캐릭터 SVG 문자열 → 이미지 */
const loadSvgImage = async (svg: string): Promise<HTMLImageElement> => {
  const img = new Image();
  img.decoding = "async";
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  return img;
};

/* ------------------------------------------------------------------ 붓질 */

/** 시드 고정 난수(카드마다 같은 종이 결) */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const drawPaper = (ctx: Ctx) => {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  // 연필 가루 같은 성긴 결(번짐 없는 작은 점)
  const rand = seeded(7);
  ctx.fillStyle = C.fg;
  for (let i = 0; i < 5000; i++) {
    ctx.globalAlpha = 0.03 + rand() * 0.05;
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 1.5, 1 + rand() * 1.5);
  }
  ctx.globalAlpha = 1;

  const w = W - MARGIN * 2;
  const h = H - MARGIN * 2;
  const outline = new Path2D(sketchRectPath(w, h, 3, { margin: MARGIN, radius: 28, amplitude: 3 }));
  ctx.fillStyle = C.surface;
  ctx.fill(outline);
  ctx.strokeStyle = C.fg;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.stroke(outline);
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.stroke(new Path2D(sketchRectPath(w, h, 11, { margin: MARGIN, inset: 4, radius: 26, amplitude: 3.5 })));
  ctx.globalAlpha = 1;
};

const drawRule = (ctx: Ctx, y: number, seed: number, from = 120, to = W - 120) => {
  ctx.save();
  ctx.translate(from, y - 4);
  ctx.strokeStyle = C.border;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D(sketchRulePath(to - from, seed, 4)));
  ctx.restore();
};

interface TextStyle {
  family: Family;
  weight: number;
  sizes: readonly number[];
  color: string;
  maxWidth: number;
}

/** 재서 맞춘 뒤 가운데 정렬로 쓴다. 그린 폭·크기를 돌려준다 */
const drawFitted = (ctx: Ctx, fonts: CardFonts, text: string, x: number, y: number, s: TextStyle) => {
  const measure = (t: string, size: number) => {
    ctx.font = fontOf(fonts, s.family, s.weight, size);
    return ctx.measureText(t).width;
  };
  const fit = fitText(text, { maxWidth: s.maxWidth, sizes: s.sizes, measure });
  ctx.font = fontOf(fonts, s.family, s.weight, fit.size);
  ctx.fillStyle = s.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(fit.text, x, y);
  return { width: ctx.measureText(fit.text).width, size: fit.size };
};

/** 이긴 사람 이름 밑 형광펜(납작한 단색 띠, 번짐 없음) */
const drawHighlight = (ctx: Ctx, x: number, y: number, width: number, size: number) => {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = C.accent;
  ctx.beginPath();
  const left = x - width / 2 - 10;
  const top = y - size * 0.38;
  ctx.moveTo(left, top + 3);
  ctx.lineTo(left + width + 20, top);
  ctx.lineTo(left + width + 18, top + size * 0.46);
  ctx.lineTo(left + 2, top + size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
};

const drawPlayer = (ctx: Ctx, fonts: CardFonts, p: CardPlayer, x: number, img: HTMLImageElement | undefined) => {
  if (img) ctx.drawImage(img, x - CHAR_W / 2, CHAR_TOP, CHAR_W, CHAR_H);
  // 발밑 그림자 대신 연필 바닥선
  drawRule(ctx, CHAR_TOP + CHAR_H + 6, x, x - CHAR_W / 2 + 30, x + CHAR_W / 2 - 30);

  const nameStyle: TextStyle = { family: "body", weight: 700, sizes: [50, 44, 38, 32], color: C.fg, maxWidth: COL_WIDTH };
  if (p.pose === "win") {
    // 크기를 먼저 재서 형광펜을 글자 뒤에 깐다
    ctx.save();
    ctx.globalAlpha = 0;
    const { width, size } = drawFitted(ctx, fonts, p.name, x, Y.name, nameStyle);
    ctx.restore();
    drawHighlight(ctx, x, Y.name, width, size);
  }
  drawFitted(ctx, fonts, p.name, x, Y.name, nameStyle);
  drawFitted(ctx, fonts, p.verdict, x, Y.verdict, { family: "body", weight: 400, sizes: [30], color: C.muted, maxWidth: COL_WIDTH });
};

const drawSlip = (ctx: Ctx, fonts: CardFonts, slip: CardSlip, x: number) => {
  if (slip.kind === "note") {
    drawFitted(ctx, fonts, slip.text, x, Y.slipTyped + 20, { family: "hand", weight: 700, sizes: [46, 40], color: C.fg, maxWidth: COL_WIDTH });
    return;
  }
  drawFitted(ctx, fonts, slip.label, x, Y.slipLabel, { family: "hand", weight: 700, sizes: [38, 34, 30], color: C.fg, maxWidth: COL_WIDTH });
  const typed = drawFitted(ctx, fonts, slip.typed, x, Y.slipTyped, {
    family: slip.latin ? "mono" : "body",
    weight: slip.latin ? 700 : 400,
    sizes: [40, 34, 28, 24],
    color: C.muted,
    maxWidth: COL_WIDTH,
  });
  // 친 글자에 빨간 취소선(한 줄 연필)
  ctx.save();
  ctx.strokeStyle = C.danger;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  const midY = Y.slipTyped - typed.size * 0.33;
  ctx.moveTo(x - typed.width / 2 - 4, midY + 1);
  ctx.lineTo(x + typed.width / 2 + 4, midY - 1);
  ctx.stroke();
  ctx.restore();
  drawFitted(ctx, fonts, `→ ${slip.intended}`, x, Y.slipIntended, { family: "body", weight: 700, sizes: [44, 38, 32, 26], color: C.fg, maxWidth: COL_WIDTH });
};

const drawCard = (ctx: Ctx, fonts: CardFonts, model: CardModel, images: readonly (HTMLImageElement | undefined)[]) => {
  drawPaper(ctx);
  const center = W / 2;
  drawFitted(ctx, fonts, model.title, center, Y.title, { family: "hand", weight: 700, sizes: [132], color: C.fg, maxWidth: W - 200 });
  drawFitted(ctx, fonts, model.caption, center, Y.caption, { family: "body", weight: 400, sizes: [34], color: C.muted, maxWidth: W - 200 });
  drawRule(ctx, Y.ruleTop, 5);
  drawFitted(ctx, fonts, model.score, center, Y.score, { family: "hand", weight: 700, sizes: [200], color: C.fg, maxWidth: W - 200 });

  model.players.slice(0, 2).forEach((p, i) => drawPlayer(ctx, fonts, p, COLS[i], images[i]));
  drawRule(ctx, Y.ruleBottom, 9);

  drawFitted(ctx, fonts, "오타 명장면", center, Y.slipHeading, { family: "hand", weight: 700, sizes: [52], color: C.fg, maxWidth: W - 200 });
  if (model.slipsShown) {
    model.players.slice(0, 2).forEach((p, i) => p.slip && drawSlip(ctx, fonts, p.slip, COLS[i]));
    // 두 장면 사이 옅은 세로 점선
    ctx.save();
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.moveTo(center, Y.slipHeading + 30);
    ctx.lineTo(center, Y.slipIntended + 8);
    ctx.stroke();
    ctx.restore();
  } else {
    drawFitted(ctx, fonts, model.neutralLine, center, Y.neutral, { family: "hand", weight: 700, sizes: [46, 40], color: C.muted, maxWidth: W - 200 });
  }

  drawFitted(ctx, fonts, model.footer, center, Y.footer, { family: "mono", weight: 700, sizes: [32], color: C.muted, maxWidth: W - 200 });
};

/** 카드 PNG 를 만든다. characterSvgs 는 나 먼저 두 사람의 정지 캐릭터 SVG */
export const renderCardPng = async (model: CardModel, characterSvgs: readonly string[]): Promise<Blob> => {
  const fonts = pageFonts();
  const [, images] = await Promise.all([
    loadFonts(fonts, model),
    Promise.all(characterSvgs.map((svg) => loadSvgImage(svg).catch(() => undefined))),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  drawCard(ctx, fonts, model, images);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"));
};
