import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createBatteryGame, RESPAWN_MS, type BatteryGame, type BatteryPlayer } from "@/lib/battery/engine";
import { batteryRoomReducer, createBatteryRoomState, type BatteryRoomState, type LateNotice } from "@/lib/battery/room";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { BatteryCodeFields } from "./battery-entry";
import { FloorSlots } from "./arena-labels";
import { GAUGE_CELLS, batteryGaugeCells } from "@/lib/battery/view";
import { BatteryCount, BatteryGauge, MatchedWord } from "./parts";
import { WordPackPicker } from "./word-pack-picker";
import { BatteryPlay } from "./play";
import { BatteryResult } from "./result";
import type { BatteryRoom } from "./use-battery-room";
import { BatteryWaiting } from "./waiting-room";

const member = (playerId: string, nickname: string, joinedAt: number): PresenceMeta => ({ playerId, nickname, ready: false, joinedAt, round: 1 });
const A = member("aaaa-0001", "철수", 1);
const B = member("bbbb-0002", "영희", 2);
const C = member("cccc-0003", "철수", 3);
const D = member("dddd-0004", "민지", 4);
const SLOT_POINTS = [
  { x: 33, y: 52 },
  { x: 67, y: 52 },
];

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
    wordPacks: game?.wordPacks ?? ["daily"],
    start: () => {},
    claim: () => {},
    rematch: () => {},
    rematchAsked: null,
    sendIntent: () => {},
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
    const html = renderToStaticMarkup(<FloorSlots slots={g.slots} points={SLOT_POINTS} matchOf={() => null} />);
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
    const html = renderToStaticMarkup(<FloorSlots slots={slots} points={SLOT_POINTS} matchOf={() => null} />);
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

  it("카운트다운: 상단 바 가운데 배지(전체 덮개 아님), 참가자 입력창은 열려 있음(iOS 키보드 미리 열기, 제출 차단은 lib 판정)", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf(B.playerId, makeGame())} now={START - 2_000} />);
    const badge = tagOf(html, "battery-start-countdown");
    expect(badge).toContain('role="status"');
    expect(badge).not.toContain("inset-0");
    expect(badge).toContain("absolute");
    expect(html).toContain("곧 시작해요");
    const input = tagOf(html, "battery-input");
    expect(input).not.toMatch(/readOnly|readonly/);
    expect(input).not.toMatch(/disabled/);
  });

  it("카운트다운·경기 중 입력창은 같은 요소(key 없음, 같은 자리)라 포커스가 유지됨", () => {
    const counting = renderToStaticMarkup(<BatteryPlay room={roomOf(B.playerId, makeGame())} now={START - 2_000} />);
    const playing = renderToStaticMarkup(<BatteryPlay room={roomOf(B.playerId, makeGame())} now={START + 1_000} />);
    const strip = (tag: string) => tag.replace(/ placeholder="[^"]*"/, "");
    expect(strip(tagOf(counting, "battery-input"))).toBe(strip(tagOf(playing, "battery-input")));
  });

  it("관전자(명단에 없음)는 입력창 readOnly", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf("zzzz-9999", makeGame())} now={START + 1_000} />);
    expect(tagOf(html, "battery-input")).toMatch(/readOnly=""|readonly=""/);
    const counting = renderToStaticMarkup(<BatteryPlay room={roomOf("zzzz-9999", makeGame())} now={START - 2_000} />);
    expect(tagOf(counting, "battery-input")).toMatch(/readOnly=""|readonly=""/);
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

describe("아레나(게임 무대)", () => {
  const four = (): BatteryGame =>
    createBatteryGame({
      game: 1,
      hostId: A.playerId,
      startAt: START,
      roster: [A, B, C, D].map((m) => ({ playerId: m.playerId, nickname: m.nickname, character: "mieum" as const })),
      rng: () => 0.25,
    });
  const roomOf4 = (meId: string, game: BatteryGame): BatteryRoom => {
    let state: BatteryRoomState = batteryRoomReducer(createBatteryRoomState(meId), { type: "presence", members: [A, B, C, D], now: 0 });
    state = batteryRoomReducer(state, { type: "event", event: { type: "state", playerId: game.hostId, game: game.game, sentAt: 0, snapshot: game }, now: 0 });
    return { ...roomOf(meId, null), state };
  };
  const actorTags = (html: string) => html.match(/<div[^>]*data-testid="battery-actor"[^>]*>/g) ?? [];
  const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];

  it("무대 컨테이너와 캐릭터(사람마다 1명, 상태·정규화 좌표), 처음엔 모두 idle", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    expect(count(html, 'data-testid="battery-arena"')).toBe(1);
    const tags = actorTags(html);
    expect(tags).toHaveLength(4);
    for (const t of tags) expect(attr(t, "data-state")).toBe("idle");
    expect(new Set(tags.map((t) => attr(t, "data-player")))).toEqual(new Set([A, B, C, D].map((m) => m.playerId)));
  });

  it("아레나 배경은 판의 맵 이미지이고, 가운데 점선 원(타원)은 없다", () => {
    const g = four();
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, { ...g, mapId: "picnic" })} now={START + 1_000} />);
    const img = html.match(/<img[^>]*data-testid="battery-map"[^>]*>/)?.[0] ?? "";
    expect(img).toContain('src="/images/battery/map-picnic.webp"');
    expect(img).toContain('aria-hidden="true"');
    expect(img).toContain("object-cover");
    expect(html).toContain('data-map="picnic"');
    // 점선 원은 없고, 좌석 그림자(실선 타원)만 남는다
    expect(html).not.toMatch(/<ellipse[^>]*stroke-dasharray/);
    expect(html).not.toContain('stroke-dasharray="7 6"');
    // mapId 가 없는 예전 상태는 기본 맵
    const legacy: Partial<BatteryGame> = { ...g };
    delete legacy.mapId;
    const old = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, legacy as BatteryGame)} now={START + 1_000} />);
    expect(old).toContain('src="/images/battery/map-desk.webp"');
  });

  it("4인 모바일 좌표: 나는 (50,84), 상대 3명은 입장 순으로 (18,27)(50,27)(82,27)", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    const pos = new Map(actorTags(html).map((t) => [attr(t, "data-player"), `${attr(t, "data-x")},${attr(t, "data-y")}`]));
    expect(pos.get(B.playerId)).toBe("50,84");
    expect(pos.get(A.playerId)).toBe("18,27");
    expect(pos.get(C.playerId)).toBe("50,27");
    expect(pos.get(D.playerId)).toBe("82,27");
  });

  it("캐릭터는 translate3d 로만 옮기고(top/left 애니메이션 없음), z-index: 상대 20 < 나 30", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    const tags = actorTags(html);
    const me = tags.find((t) => attr(t, "data-player") === B.playerId) ?? "";
    const other = tags.find((t) => attr(t, "data-player") === A.playerId) ?? "";
    expect(me).toContain("z-30");
    expect(other).toContain("z-20");
    for (const t of tags) {
      expect(t).toContain("translate3d(");
      expect(t).not.toMatch(/style="[^"]*(?:^|;|\s)(top|left):/);
    }
  });

  it("단어 라벨은 캐릭터 밖(좌석·슬롯 고정)이고 z-40, 바닥 배터리는 z-10, 바닥 그림은 z-0", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    // 캐릭터 요소 안에는 단어가 없다
    const actorStart = html.indexOf('data-testid="battery-actor"');
    const actorBlock = html.slice(actorStart, html.indexOf('data-seat="opponent"'));
    expect(actorBlock).not.toContain("battery-attack-word");
    expect(actorBlock).not.toContain("battery-floor-word");
    const wordWrap = html.match(/<span[^>]*class="([^"]*)"[^>]*><span\s+data-testid="battery-attack-word"/)?.[1] ?? "";
    expect(wordWrap).toContain("z-40");
    expect(tagOf(html, "battery-floor-slot")).toContain("z-10");
    expect(html).toMatch(/<svg[^>]*class="[^"]*z-0[^"]*"/);
  });

  it("모바일 상대 좌석 라벨은 [이름 → 공격 단어 → 캐릭터 → 5/10] 순서(데스크톱은 기존 배치 유지)", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    const part = (name: string) => html.match(new RegExp(`<span[^>]*data-seat-part="${name}"[^>]*>`))?.[0] ?? "";
    const nameTag = part("name");
    const wordTag = part("word");
    const countTag = part("count");
    // 모바일 이름 위치는 그대로(내리면 바로 아래 공격 단어 배지와 겹친다). 가독성은 크림 칩으로 해결
    expect(nameTag).toContain("bottom-[calc(var(--half)+30px)]");
    expect(nameTag).toContain("lg:bottom-[calc(var(--half)+1px)]");
    expect(wordTag).toContain("bottom-[calc(var(--half)+2px)]");
    expect(wordTag).toContain("lg:top-[calc(var(--half)+3px)]");
    expect(countTag).toContain("top-[calc(var(--half)+2px)]");
    expect(html).toMatch(/<span class="absolute top-4 [^"]*lg:top-9/);
  });

  it("모바일 상대 이름은 맵 테두리 위에서도 읽히게 종이색 반투명 칩(테마 토큰만, 데스크톱은 배경 없음)", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    const names = html.match(/<span[^>]*data-seat-part="name"[^>]*>/g) ?? [];
    expect(names).toHaveLength(3);
    for (const t of names) {
      for (const c of ["rounded-full", "bg-surface/90", "shadow-[0_1px_0_var(--color-border)]", "px-1.5", "lg:bg-transparent", "lg:px-0", "lg:py-0", "lg:rounded-none"]) {
        expect(t).toContain(c);
      }
      expect(t).not.toContain("backdrop-blur");
      expect(t).not.toMatch(/#[0-9a-fA-F]{3,8}|rgba?\(/);
    }
  });

  it("아레나 안은 다크 모드에서도 밝은 종이 맵 위 진한 잉크색(라이트 종이 표면 스코프)", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    expect(tagOf(html, "battery-arena")).toContain("arena-paper-surface");
  });

  it("모바일 4인 상대 좌석은 얇은 게이지 대신 칸 숫자 + 배터리 마크(게이지는 데스크톱만)", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4(B.playerId, four())} now={START + 1_000} />);
    const seat = html.slice(html.indexOf('data-seat="opponent"'), html.indexOf("battery-attack-word"));
    expect(seat).toContain('data-testid="battery-count"');
    expect(seat).toMatch(/hidden lg:inline-flex/);
  });

  it("관전(명단에 없음): 모두 위쪽 줄, 내 좌석 없음 + 구경 안내", () => {
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf4("zzzz-9999", four())} now={START + 1_000} />);
    const tags = actorTags(html);
    expect(tags).toHaveLength(4);
    for (const t of tags) expect(attr(t, "data-y")).toBe("27");
    expect(text(html)).toContain("구경 중이에요");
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

describe("아레나 디자인 규칙(테마 토큰만)", () => {
  const root = join(__dirname, "../..");
  const css = readFileSync(join(root, "app/globals.css"), "utf8");
  /** 최상위 규칙 블록 하나(.arena-paper-surface { ... })의 본문 */
  const ruleOf = (selector: string) => {
    const start = css.indexOf(`\n${selector} {`);
    return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
  };

  it("arena-labels.tsx 에 글래스모피즘(backdrop-blur)·하드코딩 색(hex·rgba)이 없다", () => {
    const src = readFileSync(join(__dirname, "arena-labels.tsx"), "utf8");
    expect(src).not.toContain("backdrop-blur");
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/rgba?\(/);
  });

  it(".arena-paper-surface 는 라이트 종이 토큰과 잉크색 글자를 고정한다(다크 모드에서도)", () => {
    const rule = ruleOf(".arena-paper-surface");
    expect(rule).not.toBe("");
    for (const decl of [
      "--color-bg: #f7f1e6",
      "--color-surface: #fdf9f1",
      "--color-border: #d9cab0",
      "--color-fg: #3f3428",
      "--color-muted: #84725d",
      "--color-accent: #e8b86d",
      "--color-danger: #c2410c",
      "color: var(--color-fg)",
    ]) {
      expect(rule).toContain(decl);
    }
    // 바깥 손그림 테두리는 페이지 잉크(다크 모드면 분필색)를 그대로 써서 주변 패널과 어울리게 한다
    expect(rule).toContain("--sketch-stroke: var(--page-ink)");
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

describe("배터리 15칸 비율 게이지 & 단어 모음 UI", () => {
  it("batteryGaugeCells: 0→0, 1~14→1~9, 15→10 (모바일 10칸 고정)", () => {
    expect(GAUGE_CELLS).toBe(10);
    expect(batteryGaugeCells(0)).toBe(0);
    expect(batteryGaugeCells(1)).toBe(1);
    expect(batteryGaugeCells(5)).toBe(3);
    expect(batteryGaugeCells(14)).toBe(9);
    expect(batteryGaugeCells(15)).toBe(10);
    const html = renderToStaticMarkup(<BatteryGauge battery={5} />);
    expect(html).toContain('data-filled="3"');
    const countHtml = renderToStaticMarkup(<BatteryCount playerId="a" battery={5} />);
    expect(text(countHtml)).toContain("5/15");
  });

  it("WordPackPicker: 2종 체크박스, 선택한 팩만 checked", () => {
    const html = renderToStaticMarkup(<WordPackPicker value={["idiom"]} onChange={() => {}} />);
    expect(html).toContain("일상");
    expect(html).toContain("사자성어");
    expect(html).not.toContain("CS·IT");
    expect(html).not.toContain("시사·경제");
    expect(html.match(/data-testid="word-pack-/g)).toHaveLength(2);
    expect(tagOf(html, "word-pack-idiom")).toContain("data-checked");
    expect(tagOf(html, "word-pack-daily")).not.toContain("data-checked");
  });

  it("경기 화면 상단 바에 현재 단어 모음 라벨이 표시된다", () => {
    const g = createBatteryGame({ game: 1, hostId: A.playerId, startAt: START, roster: [A, B, C].map((m) => ({ playerId: m.playerId, nickname: m.nickname, character: "mieum" as const })), rng: () => 0, wordPacks: ["daily", "idiom"] });
    const html = renderToStaticMarkup(<BatteryPlay room={roomOf(A.playerId, g)} now={START + 1_000} />);
    expect(html).toContain('data-testid="battery-word-packs"');
    expect(html).toContain("일상 · 사자성어");
  });
});
