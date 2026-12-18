import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CREATE_MODES, type CreateIdentity } from "@/lib/lobby/create-card";
import { CreateRoomFrame } from "./create-frame";
import { CreateModeStack } from "./create-mode-stack";

const render = (identity: CreateIdentity, mode: (typeof CREATE_MODES)[number] = "duel", showProfileNickname = true) =>
  renderToStaticMarkup(
    <CreateRoomFrame
      mode={mode}
      identity={identity}
      options={<p>옵션</p>}
      showProfileNickname={showProfileNickname}
      onCreate={() => {}}
    />,
  );

const openTag = (html: string, attr: string) => html.match(new RegExp(`<[^>]*${attr}[^>]*>`))?.[0] ?? "";

describe("방 만들기 공통 틀: 로그인/게스트별 닉네임 영역", () => {
  it("게스트: 닉네임 입력칸 + 모드별 버튼, 바꾸기 줄 없음", () => {
    const html = render({ kind: "guest", initial: "손님" }, "battery");
    expect(html).toContain('data-testid="battery-create-input"');
    expect(html).toContain('value="손님"');
    expect(html).toContain('data-testid="battery-create-submit"');
    expect(html).toContain("배터리 방 만들기");
    expect(html).not.toContain("바꾸기");
  });

  it("로그인(로비): 닉네임 표시·바꾸기 줄을 숨기고 입력칸도 없다", () => {
    const html = render({ kind: "profile", nickname: "관리자" }, "quiz", false);
    expect(html).not.toContain("관리자");
    expect(html).not.toContain("바꾸기");
    expect(html).not.toContain("<input");
    expect(html).toContain('data-testid="quiz-create-submit"');
    expect(html).toContain("퀴즈 방 만들기");
  });

  it("로그인(단독 페이지): 세 모드가 같은 문구로 닉네임·바꾸기 줄을 보여준다", () => {
    for (const mode of CREATE_MODES) {
      const html = render({ kind: "profile", nickname: "관리자" }, mode, true);
      expect(html).toContain("관리자");
      expect(html).toContain("닉네임으로 만들어요");
      expect(html).toContain('href="/me"');
      expect(html).toContain("바꾸기");
    }
  });

  it("닉네임이 없는 로그인 사용자: 닉네임 정하기(모드 홈으로 돌아오게)", () => {
    const html = render({ kind: "setup" }, "quiz");
    expect(html).toContain("닉네임 정하기");
    expect(html).toContain("/welcome?next=%2Fquiz");
    expect(html).not.toContain("<input");
  });

  it("불러오는 중: 비활성 버튼 + 게스트 입력칸 자리를 미리 잡아 둔다(숨김·포커스 불가)", () => {
    const html = render({ kind: "loading" });
    expect(html).toContain("불러오는 중…");
    expect(openTag(html, 'type="submit"')).toContain("disabled");
    const reserve = openTag(html, "data-reserve");
    expect(reserve).toContain("invisible");
    expect(reserve).toContain("inert");
    expect(reserve).toContain('aria-hidden="true"');
  });

  it("세 모드 모두 같은 틀 클래스(옵션 → 아래로 붙은 닉네임·버튼 묶음)", () => {
    const frames = CREATE_MODES.map((m) => openTag(render({ kind: "guest", initial: "" }, m), "data-create-frame"));
    const footers = CREATE_MODES.map((m) => openTag(render({ kind: "guest", initial: "" }, m), "data-create-footer"));
    for (const f of frames) expect(f.replace(/data-create-frame="\w+"/, "")).toBe(frames[0].replace(/data-create-frame="\w+"/, ""));
    expect(new Set(footers).size).toBe(1);
    expect(frames[0]).toContain("h-full");
    expect(footers[0]).toContain("mt-auto");
  });
});

describe("로비 모드 겹침 스택: 탭을 바꿔도 높이가 그대로", () => {
  const html = renderToStaticMarkup(
    <CreateModeStack active="battery" panels={{ duel: <p>대결</p>, battery: <p>배터리</p>, quiz: <p>퀴즈</p> }} />,
  );
  const layers = html.match(/<div[^>]*data-mode-layer[^>]*>/g) ?? [];

  it("세 모드를 같은 그리드 칸에 겹쳐 두어 가장 큰 높이를 쓴다", () => {
    expect(openTag(html, "data-create-stack")).toContain("grid");
    expect(layers).toHaveLength(3);
    for (const l of layers) expect(l).toContain("[grid-area:1/1]");
  });

  it("고른 모드만 보이고, 나머지는 숨김 + inert + aria-hidden 으로 입력·포커스·스크린리더에서 빠진다", () => {
    const [duel, battery, quiz] = layers;
    for (const hidden of [duel, quiz]) {
      expect(hidden).toContain("invisible");
      expect(hidden).toContain("inert");
      expect(hidden).toContain('aria-hidden="true"');
    }
    expect(battery).not.toContain("invisible");
    expect(battery).not.toContain("inert");
    expect(battery).not.toContain("aria-hidden");
    expect(html).toContain("대결");
    expect(html).toContain("퀴즈");
  });
});
