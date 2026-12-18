import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LobbyClient } from "./lobby-client";
import { RoomPanel } from "./room-panel";
import { CharacterPanel } from "./character-panel";
import { SiteHeader } from "@/components/site-header";

describe("메인 화면: 멀티플레이 중심", () => {
  const room = renderToStaticMarkup(<RoomPanel />);
  const lobby = renderToStaticMarkup(<LobbyClient />);

  it("메인 버튼은 방 만들기·방 참가 두 개(2열)", () => {
    expect(room).toMatch(/grid grid-cols-2/);
    expect(room).toContain("방 만들기");
    expect(room).toContain("방 참가");
    expect(room).not.toContain("코드로 입장");
  });

  it("메인에서 배터리 쟁탈전 별도 버튼과 혼자 연습 버튼을 뺀다", () => {
    expect(room).not.toContain('data-testid="lobby-battery"');
    expect(room).not.toContain('href="/practice"');
    expect(room).not.toContain("혼자 연습");
  });

  it("'1:1'·'1대1' 문구를 쓰지 않는다", () => {
    expect(lobby).not.toMatch(/1\s*:\s*1|1대1|일대일/);
  });
});

describe("혼자 연습은 내 정보 옆으로", () => {
  it("내 캐릭터 패널의 내 정보 버튼 바로 옆에 /practice 링크", () => {
    const html = renderToStaticMarkup(<CharacterPanel />);
    const me = html.indexOf("내 정보");
    const practice = html.indexOf('href="/practice"');
    expect(me).toBeGreaterThan(-1);
    expect(practice).toBeGreaterThan(me);
    expect(html).toContain("혼자 연습");
    // 둘이 같은 줄(한 묶음)에 있다
    const between = html.slice(me, practice);
    expect(between).not.toContain("</div>");
  });

  it("위쪽 사이트 헤더에는 넣지 않는다(내 정보 버튼이 거기 없음)", () => {
    expect(renderToStaticMarkup(<SiteHeader />)).not.toContain('href="/practice"');
  });
});
