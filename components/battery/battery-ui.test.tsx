import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createBatteryGame, RESPAWN_MS, type BatteryGame, type BatteryPlayer } from "@/lib/battery/engine";
import { batteryRoomReducer, createBatteryRoomState, type BatteryRoomState, type LateNotice } from "@/lib/battery/room";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { BatteryCodeFields } from "./battery-entry";
import { FloorZone } from "./floor-zone";
import { MatchedWord } from "./parts";
import { BatteryPlay } from "./play";
import { BatteryResult } from "./result";
import type { BatteryRoom } from "./use-battery-room";
import { BatteryWaiting } from "./waiting-room";

const member = (playerId: string, nickname: string, joinedAt: number): PresenceMeta => ({ playerId, nickname, ready: false, joinedAt, round: 1 });
const A = member("aaaa-0001", "철수", 1);
const B = member("bbbb-0002", "영희", 2);
const C = member("cccc-0003", "철수", 3);

const START = 100_000;
const makeGame = (): BatteryGame =>
  createBatteryGame({
    game: 1,
    hostId: A.playerId,
    startAt: START,
    roster: [A, B, C].map((m) => ({ playerId: m.playerId, nickname: m.nickname, character: "mieum" as const })),
    rng: () => 0.25,
  });

const patch = (g: BatteryGame, id: string, f: Partial<BatteryPlayer>): BatteryGame => ({
  ...g,
  version: g.version + 1,
  players: g.players.map((p) => (p.playerId === id ? { ...p, ...f } : p)),
});

const roomOf = (meId: string, game: BatteryGame | null, extra: Partial<BatteryRoom> = {}, late: LateNotice | null = null): BatteryRoom => {
  let state: BatteryRoomState = batteryRoomReducer(createBatteryRoomState(meId), { type: "presence", members: [A, B, C], now: 0 });
  if (game) state = batteryRoomReducer(state, { type: "event", event: { type: "state", playerId: game.hostId, game: game.game, sentAt: 0, snapshot: game }, now: 0 });
  return {
    state: { ...state, late },
    status: "joined",
    connection: "connected",
    isHost: meId === A.playerId,
    canStart: meId === A.playerId,
    start: () => {},
    claim: () => {},
    rematch: () => {},
    rematchAsked: null,
    ...extra,
  };
};

const count = (html: string, needle: string) => html.split(needle).length - 1;
const tagOf = (html: string, testId: string) => html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? "";
const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("강조 단어", () => {
  it("맞은 글자는 칠하고, 조합 중인 다음 글자는 점선 밑줄", () => {
    const html = renderToStaticMarkup(<MatchedWord word="사과나" match={{ chars: 1, partial: true, complete: false }} />);
    expect(count(html, "data-matched")).toBe(1);
    expect(html).toContain("decoration-dashed");
  });
});

describe("진입(/battery) 코드 입력", () => {
  it("코드 입력칸과 들어가기 버튼 식별자", () => {
    const html = renderToStaticMarkup(<BatteryCodeFields onGo={() => {}} />);
    expect(html).toContain('data-testid="battery-code-input"');
    expect(html).toContain('data-testid="battery-code-submit"');
  });
});

describe("대기실", () => {
  it("참가자 3/4, 같은 이름은 (2), 자리 식별자, 방장에게만 시작 버튼, 초대 링크 복사", () => {
    const host = renderToStaticMarkup(<BatteryWaiting code="K7P2QX" room={roomOf(A.playerId, null)} />);
    expect(host).toContain("참가자 3/4");
    expect(host).toContain("철수(2)");
    expect(count(host, 'data-testid="battery-seat"')).toBe(3);
    expect(host).toContain(`data-player="${B.playerId}"`);
    expect(host).toContain('data-testid="battery-start"');
    expect(host).toContain('data-testid="battery-invite-copy"');
    expect(host).toContain('data-testid="battery-invite-status"');
    expect(host).toContain("/battery/K7P2QX");
    const guest = renderToStaticMarkup(<BatteryWaiting code="K7P2QX" room={roomOf(B.playerId, null)} />);
    expect(guest).not.toContain('data-testid="battery-start"');
    expect(guest).toContain("방장이 시작하면 바로 시작해요");
  });
});

describe("공용 바닥 배터리", () => {
  it("슬롯 2개(slot·spawnId·종류), 단어 식별자", () => {
    const g = makeGame();
    const html = renderToStaticMarkup(<FloorZone slots={g.slots} matchOf={() => null} />);
    expect(count(html, 'data-testid="battery-floor-slot"')).toBe(2);
    expect(html).toMatch(/data-testid="battery-floor-slot"[^>]*data-slot="0"[^>]*data-spawn-id="1"[^>]*data-kind="normal"/);
    expect(html).toMatch(/data-testid="battery-floor-slot"[^>]*data-slot="1"[^>]*data-spawn-id="2"/);
    expect(count(html, 'data-testid="battery-floor-word"')).toBe(2);
    expect(text(html)).toContain(g.slots[0].word as string);
    expect(text(html)).toContain("+1");
  });
  it("급속 배터리는 +2·번개 마크·노란 강조, 빈 슬롯은 점선(높이 고정)·단어 없음", () => {
    const g = makeGame();
    const slots: BatteryGame["slots"] = [
      { ...g.slots[0], kind: "fast" },
      { ...g.slots[1], word: null, kind: null, respawnAt: START + RESPAWN_MS },
    ];
    const html = renderToStaticMarkup(<FloorZone slots={slots} matchOf={() => null} />);
    expect(tagOf(html, "battery-floor-slot")).toContain('data-kind="fast"');
    const fastSlot = html.slice(0, html.indexOf('data-slot="1"'));
    expect(fastSlot).toContain("border-accent");
    expect(text(html)).toContain("+2");
    expect(html).toContain("<svg");
    expect(html).toMatch(/data-slot="1"[^>]*data-spawn-id="2"[^>]*data-kind="empty"/);
    expect(count(html, 'data-testid="battery-floor-word"')).toBe(1);
    expect(html).toContain("border-dashed");
  });
});

describe("경기 화면", () => {
  it("상대 공격 단어(상대별, 내 것은 안 보임)·바닥 2개·칸 숫자·다음 방전·입력창", () => {
    const g = makeGame();
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf(B.playerId, g)} now={START + 1_000} />);
    expect(html).toContain('data-testid="battery-input"');
    expect(count(html, 'data-testid="battery-attack-word"')).toBe(2);
    expect(html).toContain(`data-target="${A.playerId}"`);
    expect(html).toContain(`data-target="${C.playerId}"`);
    expect(html).not.toContain(`data-target="${B.playerId}"`);
    expect(text(html)).not.toContain(g.players[1].attackWord as string);
    expect(count(html, 'data-testid="battery-floor-slot"')).toBe(2);
    expect(count(html, 'data-testid="battery-count"')).toBe(3);
    for (const id of [A, B, C].map((m) => m.playerId)) expect(html).toMatch(new RegExp(`data-testid="battery-count"[^>]*data-player="${id}"`));
    expect(tagOf(html, "battery-drain-countdown")).toBeTruthy();
    expect(text(html)).toContain("다음 방전 11초");
    expect(text(html)).toContain("배터리 쟁탈전");
    expect(html).not.toContain("battery-start-countdown");
    expect(html).not.toContain('data-testid="battery-late"');
  });

  it("카운트다운: 상단 바 가운데 배지(전체 덮개 아님), 입력은 막힘", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf(B.playerId, makeGame())} now={START - 2_000} />);
    const badge = tagOf(html, "battery-start-countdown");
    expect(badge).toContain('role="status"');
    expect(badge).not.toContain("inset-0");
    expect(badge).toContain("absolute");
    expect(html).toContain("곧 시작해요");
    expect(tagOf(html, "battery-input")).toMatch(/readOnly=""|readonly=""/);
  });

  it("저전력(1~2칸)·방전(0칸) 표시", () => {
    let g = patch(makeGame(), A.playerId, { battery: 2 });
    g = patch(g, C.playerId, { battery: 0, eliminatedAt: START + 500, attackWord: null });
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf(B.playerId, g)} now={START + 1_000} />);
    expect(html).toMatch(/data-low-power="true"[^>]*data-fx-card="aaaa-0001"|data-fx-card="aaaa-0001"[^>]*data-low-power="true"/);
    expect(html).toContain('data-drained="true"');
    expect(html).toContain("grayscale");
    expect(text(html)).toContain("방전");
    expect(count(html, 'data-testid="battery-attack-word"')).toBe(1);
  });

  it("내가 방전되면 입력을 막고 관전 안내", () => {
    const g = patch(makeGame(), B.playerId, { battery: 0, eliminatedAt: START + 500, attackWord: null });
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf(B.playerId, g)} now={START + 1_000} />);
    expect(text(html)).toContain("방전됐어요");
    expect(tagOf(html, "battery-input")).toMatch(/readOnly=""|readonly=""/);
  });

  it("채갔어요 / 늦었어요 오버레이는 absolute(레이아웃을 밀지 않음)", () => {
    const stolen = renderToStaticMarkup(
      <BatteryPlay room={roomOf(B.playerId, makeGame(), {}, { kind: "stolen", byId: A.playerId, word: "사과", at: START + 900 })} now={START + 1_000} />,
    );
    const tag = tagOf(stolen, "battery-late");
    expect(tag).toContain("absolute");
    expect(tag).toContain("pointer-events-none");
    expect(text(stolen)).toContain("철수가 채갔어요!");
    const late = renderToStaticMarkup(
      <BatteryPlay room={roomOf(B.playerId, makeGame(), {}, { kind: "late", byId: null, word: "사과", at: START + 900 })} now={START + 1_000} />,
    );
    expect(text(late)).toContain("한 발 늦었어요!");
  });
});

describe("결과 화면", () => {
  it("순위표 + 타이틀 + 바로 다시 하기 + 로비로", () => {
    let g = patch(makeGame(), A.playerId, { battery: 10 });
    g = patch(g, B.playerId, { battery: 0, eliminatedAt: START + 30_000, attackWord: null });
    g = patch(g, C.playerId, { battery: 0, eliminatedAt: START + 20_000, attackWord: null, left: true });
    g = { ...g, winnerId: A.playerId, endReason: "full", endedAt: START + 40_000 };
    const html = renderToStaticMarkup(<BatteryResult room={roomOf(B.playerId, g)} game={g} />);
    expect(html).toContain('data-testid="battery-result"');
    expect(html).toContain('data-testid="battery-rematch"');
    expect(count(html, 'data-testid="battery-rank"')).toBe(3);
    expect(html).toMatch(new RegExp(`data-testid="battery-rank"[^>]*data-player="${A.playerId}"`));
    const t = text(html);
    expect(t).toContain("바로 다시 하기");
    expect(t).toContain("로비로 가기");
    expect(t).toContain("완충 1등");
    expect(t).toContain("철수님이 먼저 완충했어요");
    expect(t).toContain("나갔어요");
    expect(t).toContain("방전");
  });
});

describe("문구·잔재 규칙", () => {
  const root = join(__dirname, "../..");
  const files = [
    ...readdirSync(__dirname).map((f) => join(__dirname, f)),
    ...["app/battery", "app/battery/[code]", "lib/battery"].flatMap((d) => readdirSync(join(root, d)).map((f) => join(root, d, f))),
    join(root, "lib/realtime/battery.ts"),
  ].filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.tsx") && !f.endsWith(".test.ts"));

  it("화면 문구에 일대일 표기가 없다", () => {
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toContain(["1", "1"].join(":"));
  });
  it("다른 게임 이름이 남아 있지 않다", () => {
    const banned = [["tu", "be"].join(""), ["튜", "브"].join(""), ["풍", "덩"].join("")];
    for (const f of files) for (const word of banned) expect(readFileSync(f, "utf8").toLowerCase(), f).not.toContain(word);
  });
});
