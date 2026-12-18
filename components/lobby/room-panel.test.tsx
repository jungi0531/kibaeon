import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RoomPanel } from "./room-panel";

describe("로비 방 패널", () => {
  const html = renderToStaticMarkup(<RoomPanel />);

  it("기존 키캡 세 개(방 만들기·코드로 입장·혼자 연습)는 그대로", () => {
    expect(html).toContain("방 만들기");
    expect(html).toContain("코드로 입장");
    expect(html).toContain('href="/practice"');
  });

  it("튜브 대전(2~4명) 진입점이 /tube 로 간다", () => {
    expect(html).toMatch(/<a[^>]*href="\/tube"[^>]*>[\s\S]*튜브 대전 \(2~4명\)/);
  });
});
