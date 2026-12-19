import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createDuelState, type DuelState, type Phase } from "@/lib/duel/machine";
import { DuelPlay } from "./play";

const A = { playerId: "aaaa-1111", nickname: "가나", joinedAt: 1 };
const B = { playerId: "bbbb-2222", nickname: "다라", joinedAt: 2 };

const stateOf = (phase: Phase): DuelState => ({
  ...createDuelState(A.playerId),
  members: [A, B].map((m) => ({ ...m, ready: true, round: 1 })),
  phase,
  round: 1,
  sentenceId: 1,
  startAt: Date.now() + 3_000,
  startedBy: A.playerId,
  roster: [A, B],
});

const noop = () => {};
const render = (phase: Phase) =>
  renderToStaticMarkup(
    <DuelPlay
      room={{ state: stateOf(phase), status: "joined", connection: "connected", send: noop, setReady: noop, toLobby: noop, reportSlips: noop }}
    />,
  );

const inputTag = (html: string) => {
  const m = html.match(/<input[^>]*data-testid="duel-input"[^>]*>/);
  if (!m) throw new Error("duel-input 없음");
  return m[0];
};

describe("맞대결 경기 화면 입력창", () => {
  it("카운트다운: 입력창이 열려 있음(readOnly·disabled 아님 → iOS 에서 탭해 키보드를 미리 열 수 있음)", () => {
    const input = inputTag(render("countdown"));
    expect(input).not.toMatch(/readOnly|readonly/);
    expect(input).not.toMatch(/disabled/);
    expect(input).toContain('placeholder="곧 시작해요…"');
  });

  it("카운트다운·경기 중 입력창은 같은 요소(placeholder 만 다름)라 시작 전환에 포커스가 유지됨", () => {
    const strip = (tag: string) => tag.replace(/ placeholder="[^"]*"/, "");
    expect(strip(inputTag(render("countdown")))).toBe(strip(inputTag(render("playing"))));
  });

  it("입력 글자는 16px 이상(iOS 확대 방지): text-plain-lg", () => {
    expect(inputTag(render("countdown"))).toContain("text-plain-lg");
  });
});
