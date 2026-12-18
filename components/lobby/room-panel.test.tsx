import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NicknameForm } from "@/components/duel/nickname-form";
import { RoomPanel } from "./room-panel";

describe("로비 방 패널", () => {
  const html = renderToStaticMarkup(<RoomPanel />);

  it("기존 키캡 세 개(방 만들기·코드로 입장·혼자 연습)는 그대로", () => {
    expect(html).toContain("방 만들기");
    expect(html).toContain("코드로 입장");
    expect(html).toContain('href="/practice"');
    expect(html).toMatch(/grid grid-cols-3/);
  });

  it("배터리 쟁탈전(2~4명) 키캡이 /battery 로 간다(번개 아이콘, 식별자)", () => {
    const link = html.match(/<a[^>]*data-testid="lobby-battery"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
    expect(link).toContain('href="/battery"');
    expect(link).toContain("배터리 쟁탈전 (2~4명)");
    expect(link).toContain("<svg");
    expect(link).toContain("w-full");
  });
});

describe("닉네임 폼 식별자", () => {
  it("testId 가 있으면 입력칸·버튼에 붙고, 없으면 붙지 않는다", () => {
    const withId = renderToStaticMarkup(<NicknameForm submitLabel="입장하기" testId="battery-join" onSubmit={() => {}} />);
    expect(withId).toContain('data-testid="battery-join-input"');
    expect(withId).toContain('data-testid="battery-join-submit"');
    expect(renderToStaticMarkup(<NicknameForm submitLabel="입장하기" onSubmit={() => {}} />)).not.toContain("data-testid");
  });
});
