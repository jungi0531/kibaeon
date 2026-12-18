import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RoomNotFound } from "./room-not-found";

const text = (html: string) => html.replace(/<[^>]+>/g, "");
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

describe("없는 방 안내 화면", () => {
  it("제목·설명·로비로 돌아가기(주 버튼)·새 방 만들기", () => {
    const html = renderToStaticMarkup(<RoomNotFound createHref="/battery" createLabel="새 배터리 방 만들기" />);
    expect(html).toContain('data-testid="room-not-found"');
    const t = text(html);
    expect(t).toContain("없는 방이에요");
    expect(t).toContain("방이 이미 끝났거나, 방 코드·게임 모드가 맞지 않을 수 있어요.");
    expect(t).toContain("로비로 돌아가기");
    expect(t).toContain("새 배터리 방 만들기");
    expect(hrefs(html)).toEqual(["/", "/battery"]);
    // 로비로 돌아가기가 주 버튼
    const lobby = html.match(/<a[^>]*href="\/"[^>]*>/)?.[0] ?? "";
    expect(lobby).toContain("keycap-primary");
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
