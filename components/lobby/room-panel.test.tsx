import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// 방 만들기 폼은 useRouter 를 쓴다. 정적 렌더에는 앱 라우터가 없으므로 가짜로 바꾼다
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
import { NicknameForm } from "@/components/duel/nickname-form";
import { GUEST_INTRO, MEMBER_INTRO } from "@/lib/lobby/create-card";
import { LobbyCreateBody, RoomPanel } from "./room-panel";

describe("로비 방 만들기 시트 본문", () => {
  it("안내 문구를 받아 그리고, 세 모드 폼을 겹침 스택에 모두 둔다(고른 모드만 보임)", () => {
    const html = renderToStaticMarkup(<LobbyCreateBody mode="quiz" intro={MEMBER_INTRO} />);
    expect(html).toContain(MEMBER_INTRO);
    expect(html).not.toContain("회원가입");
    expect(html).toContain("data-create-stack");
    for (const m of ["duel", "battery", "quiz"]) expect(html).toContain(`data-create-frame="${m}"`);
    const visible = (html.match(/<div[^>]*data-mode-layer[^>]*>/g) ?? []).filter((t) => !t.includes("invisible"));
    expect(visible).toHaveLength(1);
    expect(visible[0]).toContain('data-mode-layer="quiz"');
  });

  it("퀴즈 폼은 팩·문제 수를 함께 고르되, 시트 높이를 아끼려 팩 설명 줄은 뺀다", () => {
    const html = renderToStaticMarkup(<LobbyCreateBody mode="quiz" intro={MEMBER_INTRO} />);
    expect(html).toContain('data-testid="quiz-create-options"');
    for (const p of ["all", "kbs", "basic"]) expect(html).toContain(`data-testid="quiz-pack-${p}"`);
    expect(html).toContain('data-testid="quiz-count-10"');
    expect(html).not.toContain('data-testid="quiz-pack-detail"');
  });

  it("게스트 안내 문구는 회원가입이 필요 없다고 알린다", () => {
    expect(renderToStaticMarkup(<LobbyCreateBody mode="duel" intro={GUEST_INTRO} />)).toContain("회원가입은 필요 없어요");
  });
});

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
