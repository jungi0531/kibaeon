import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NicknameForm } from "@/components/duel/nickname-form";
import { RoomPanel } from "./room-panel";

describe("로비 방 패널", () => {
  const html = renderToStaticMarkup(<RoomPanel />);

  it("멀티플레이 키캡 두 개(방 만들기·방 참가)", () => {
    expect(html).toContain("방 만들기");
    expect(html).toContain("방 참가");
    expect(html).toMatch(/grid grid-cols-2/);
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
