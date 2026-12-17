import { describe, expect, it } from "vitest";
import { fontCssUrl, loadGoogleFont, parseFontSrc, uniqueChars } from "./og-font";

describe("uniqueChars", () => {
  it("겹치는 글자와 공백을 빼고 순서를 지킨다", () => {
    expect(uniqueChars("키배온 키배온")).toBe("키배온");
  });
  it("빈 입력은 빈 문자열", () => {
    expect(uniqueChars("")).toBe("");
    expect(uniqueChars("   ")).toBe("");
  });
  it("여러 줄을 합친다", () => {
    expect(uniqueChars("ab", "bc")).toBe("abc");
  });
});

describe("fontCssUrl", () => {
  it("글꼴 이름·굵기·글자를 주소에 담는다", () => {
    const url = new URL(fontCssUrl("Noto Sans KR", 700, "키배온"));
    expect(url.origin + url.pathname).toBe("https://fonts.googleapis.com/css2");
    expect(url.searchParams.get("family")).toBe("Noto Sans KR:wght@700");
    expect(url.searchParams.get("text")).toBe("키배온");
  });
});

describe("parseFontSrc", () => {
  it("truetype 주소를 꺼낸다", () => {
    const css = "@font-face { src: url(https://fonts.gstatic.com/l/font?kit=abc&v=1) format('truetype'); }";
    expect(parseFontSrc(css)).toBe("https://fonts.gstatic.com/l/font?kit=abc&v=1");
  });
  it("opentype 도 된다", () => {
    expect(parseFontSrc("src: url(https://x.test/a.otf) format('opentype')")).toBe("https://x.test/a.otf");
  });
  it("woff2 만 있으면 쓸 수 없어 null", () => {
    expect(parseFontSrc("src: url(https://x.test/a.woff2) format('woff2')")).toBeNull();
  });
  it("문자열이 아니거나 비면 null", () => {
    expect(parseFontSrc(undefined)).toBeNull();
    expect(parseFontSrc(42)).toBeNull();
    expect(parseFontSrc("")).toBeNull();
  });
});

const ok = (body: string | ArrayBuffer) => new Response(body, { status: 200 });

describe("loadGoogleFont", () => {
  it("CSS 를 받아 글꼴 파일을 가져온다", async () => {
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const calls: string[] = [];
    const fetcher = async (input: string) => {
      calls.push(input);
      return input.startsWith("https://fonts.googleapis.com")
        ? ok("src: url(https://fonts.gstatic.com/f.ttf) format('truetype')")
        : ok(bytes);
    };
    const data = await loadGoogleFont("Gaegu", 700, "키배온", fetcher);
    expect(data?.byteLength).toBe(3);
    expect(calls[1]).toBe("https://fonts.gstatic.com/f.ttf");
  });
  it("네트워크 오류면 null (빌드가 깨지지 않는다)", async () => {
    const data = await loadGoogleFont("Gaegu", 700, "키", async () => {
      throw new Error("offline");
    });
    expect(data).toBeNull();
  });
  it("응답이 실패면 null", async () => {
    expect(await loadGoogleFont("Gaegu", 700, "키", async () => new Response("", { status: 500 }))).toBeNull();
  });
  it("CSS 에 쓸 수 있는 주소가 없으면 null", async () => {
    expect(await loadGoogleFont("Gaegu", 700, "키", async () => ok("nothing"))).toBeNull();
  });
  it("글자가 없으면 요청하지 않는다", async () => {
    let called = false;
    const data = await loadGoogleFont("Gaegu", 700, "  ", async () => {
      called = true;
      return ok("");
    });
    expect(data).toBeNull();
    expect(called).toBe(false);
  });
});
