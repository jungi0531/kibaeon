import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RoomNotFound, retryAction } from "./room-not-found";

const text = (html: string) => html.replace(/<[^>]+>/g, "");
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

describe("없는 방 안내 화면", () => {
  it("제목·설명·다시 시도(주 버튼)·로비로 돌아가기·새 방 만들기", () => {
    const html = renderToStaticMarkup(<RoomNotFound createHref="/battery" createLabel="새 배터리 방 만들기" />);
    expect(html).toContain('data-testid="room-not-found"');
    const t = text(html);
    expect(t).toContain("없는 방이에요");
    expect(t).toContain("방이 이미 끝났거나, 방 코드·게임 모드가 맞지 않을 수 있어요.");
    expect(t).toContain("로비로 돌아가기");
    expect(t).toContain("새 배터리 방 만들기");
    expect(hrefs(html)).toEqual(["/", "/battery"]);
    // 다시 시도가 주 버튼(키캡 button), 링크 둘은 보조
    expect(t).toContain("다시 시도");
    const retry = html.match(/<button[^>]*data-testid="room-not-found-retry"[^>]*>/)?.[0] ?? "";
    expect(retry).toContain('type="button"');
    expect(retry).toContain("keycap-primary");
    for (const a of html.match(/<a[^>]*>/g) ?? []) expect(a).not.toContain("keycap-primary");
  });

  it("다시 시도: onRetry 를 주면 그걸 부르고, 기본은 페이지 새로고침", () => {
    const onRetry = vi.fn();
    retryAction(onRetry)();
    expect(onRetry).toHaveBeenCalledOnce();

    const reload = vi.fn();
    vi.stubGlobal("window", { location: { reload } });
    try {
      retryAction(undefined)();
      expect(reload).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("대결·배터리·퀴즈 방 화면이 status === \"not-found\" 일 때 이 화면을 쓴다(각 모드의 새 방 주소로)", () => {
    const root = join(__dirname, "..");
    const cases = [
      ["app/duel/[code]/room-client.tsx", 'createHref="/duel"'],
      ["app/battery/[code]/room-client.tsx", 'createHref="/battery"'],
      ["app/quiz/[code]/room-client.tsx", 'createHref="/quiz"'],
    ] as const;
    for (const [file, href] of cases) {
      const src = readFileSync(join(root, file), "utf8");
      expect(src, file).toContain('status === "not-found"');
      expect(src, file).toContain("<RoomNotFound");
      expect(src, file).toContain(href);
    }
  });
});
