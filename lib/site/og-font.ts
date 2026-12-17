/**
 * 공유 이미지(next/og)용 한글 글꼴 불러오기.
 * Google Fonts CSS API 에 필요한 글자만(text=) 요청해 TTF/OTF 를 받는다.
 * 실패하면 null — 호출하는 쪽은 글꼴 없이 그린다(빌드가 깨지지 않는다).
 */

export type FontWeight = 400 | 700;
export type Fetcher = (input: string) => Promise<Response>;

/** 겹치는 글자·공백을 뺀 글자 모음(처음 나온 순서) */
export const uniqueChars = (...texts: string[]): string =>
  [...new Set([...texts.join("")].filter((ch) => ch.trim() !== ""))].join("");

export const fontCssUrl = (family: string, weight: FontWeight, text: string): string => {
  const params = new URLSearchParams({ family: `${family}:wght@${weight}`, text });
  return `https://fonts.googleapis.com/css2?${params.toString()}`;
};

const SRC_PATTERN = /src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype)['"]\)/;

/** @font-face CSS 에서 satori 가 읽을 수 있는(TTF/OTF) 글꼴 주소 */
export const parseFontSrc = (css: unknown): string | null => {
  if (typeof css !== "string") return null;
  const match = SRC_PATTERN.exec(css);
  return match ? match[1].trim() : null;
};

export const loadGoogleFont = async (
  family: string,
  weight: FontWeight,
  text: string,
  fetcher: Fetcher = (input) => fetch(input),
): Promise<ArrayBuffer | null> => {
  const chars = uniqueChars(text);
  if (chars === "") return null;
  try {
    const cssRes = await fetcher(fontCssUrl(family, weight, chars));
    if (!cssRes.ok) return null;
    const src = parseFontSrc(await cssRes.text());
    if (!src) return null;
    const fontRes = await fetcher(src);
    if (!fontRes.ok) return null;
    return await fontRes.arrayBuffer();
  } catch {
    return null;
  }
};
