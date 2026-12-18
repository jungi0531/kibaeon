import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { createTubeGame, type TubeGame } from "@/lib/tube/engine";
import { createTubeRoomState, tubeRoomReducer, type TubeRoomState } from "@/lib/tube/room";
import { MatchedWord, TubeCount } from "./parts";
import { TubePlay } from "./play";
import { TubeResult } from "./result";
import type { TubeRoom } from "./use-tube-room";
import { TubeWaiting } from "./waiting-room";
import { WaterScene } from "./water-scene";

const member = (playerId: string, nickname: string, joinedAt: number): PresenceMeta => ({ playerId, nickname, ready: false, joinedAt, round: 1 });
const A = member("aaaa-0001", "철수", 1);
const B = member("bbbb-0002", "영희", 2);
const C = member("cccc-0003", "철수", 3);

const START = 100_000;
const makeGame = (): TubeGame =>
  createTubeGame({
    game: 1,
    hostId: A.playerId,
    startAt: START,
    roster: [A, B, C].map((m) => ({ playerId: m.playerId, nickname: m.nickname, character: "mieum" as const })),
    rng: () => 0.25,
  });

const roomOf = (meId: string, game: TubeGame | null, extra: Partial<TubeRoom> = {}): TubeRoom => {
  let state: TubeRoomState = tubeRoomReducer(createTubeRoomState(meId), { type: "presence", members: [A, B, C], now: 0 });
  if (game) state = tubeRoomReducer(state, { type: "event", event: { type: "state", playerId: game.hostId, game: game.game, sentAt: 0, snapshot: game }, now: 0 });
  return {
    state,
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

describe("강조 단어·튜브 숫자", () => {
  it("맞은 글자는 칠하고, 조합 중인 다음 글자는 점선 밑줄", () => {
    const html = renderToStaticMarkup(<MatchedWord word="사과나" match={{ chars: 1, partial: true, complete: false }} />);
    expect(count(html, "data-matched")).toBe(1);
    expect(html).toContain("decoration-dashed");
  });
  it("튜브 숫자는 식별자와 플레이어 id 를 가진다", () => {
    const html = renderToStaticMarkup(<TubeCount playerId="p-1" tubes={3} />);
    expect(html).toContain('data-testid="tube-count"');
    expect(html).toContain('data-player="p-1"');
    expect(html).toContain("튜브 3칸");
  });
});

describe("대기실", () => {
  it("참가자 3/4, 같은 이름은 (2), 방장에게만 시작 버튼", () => {
    const host = renderToStaticMarkup(<TubeWaiting code="K7P2QX" room={roomOf(A.playerId, null)} />);
    expect(host).toContain("참가자 3/4");
    expect(host).toContain("철수(2)");
    expect(host).toContain('data-testid="tube-start"');
    expect(host).toContain("초대 링크 복사");
    const guest = renderToStaticMarkup(<TubeWaiting code="K7P2QX" room={roomOf(B.playerId, null)} />);
    expect(guest).not.toContain('data-testid="tube-start"');
    expect(guest).toContain("방장이 시작하면 바로 시작해요");
  });
});

describe("경기 화면(모바일 배치)", () => {
  it("상대 공격 단어(상대별)·내 회복 단어·튜브 칸·침몰 카운트다운·입력창", () => {
    const g = makeGame();
    const html = renderToStaticMarkup(<TubePlay room={roomOf(B.playerId, g)} now={START + 1_000} />);
    expect(html).toContain('data-testid="tube-input"');
    expect(count(html, 'data-testid="tube-attack-word"')).toBe(2);
    expect(html).toContain(`data-target="${A.playerId}"`);
    expect(html).toContain(`data-target="${C.playerId}"`);
    expect(html).not.toContain(`data-target="${B.playerId}"`); // 내 공격 단어는 보이지 않는다
    expect(html).toContain('data-testid="tube-heal-word"');
    const text = html.replace(/<[^>]+>/g, "");
    expect(text).toContain(g.players[1].healWord as string);
    expect(text).not.toContain(g.players[1].attackWord as string);
    expect(count(html, 'data-testid="tube-count"')).toBe(3);
    expect(html).toContain("다음 침몰까지 11초");
  });

  it("탈락하면 입력창을 막고 관전 안내", () => {
    let g = makeGame();
    g = { ...g, players: g.players.map((p) => (p.playerId === B.playerId ? { ...p, tubes: 0, eliminatedAt: START + 500, attackWord: null, healWord: null } : p)) };
    const html = renderToStaticMarkup(<TubePlay room={roomOf(B.playerId, g)} now={START + 1_000} />);
    expect(html).toContain("탈락했어요. 남은 대결을 지켜봐요");
    const input = html.match(/<input[^>]*data-testid="tube-input"[^>]*>/)?.[0] ?? "";
    expect(input).toMatch(/readOnly=""|readonly=""/);
    expect(html).not.toContain('data-testid="tube-heal-word"');
  });

  it("카운트다운 중에는 입력을 막는다", () => {
    const html = renderToStaticMarkup(<TubePlay room={roomOf(B.playerId, makeGame())} now={START - 2_000} />);
    expect(html).toContain("시작까지 2초");
    expect(html).toContain("곧 시작해요");
  });
});

describe("경기 화면(데스크톱 물 장면)", () => {
  const scene = (g: TubeGame, countdown: number | null) =>
    renderToStaticMarkup(
      <WaterScene game={g} meId={B.playerId} names={new Map()} hits={{}} matchOf={() => null} countdown={countdown} />,
    );

  it("카운트다운은 장면 위쪽 가운데 배지(캐릭터 위를 덮는 전체 오버레이가 아님), 스크린리더 안내 유지", () => {
    const html = scene(makeGame(), 2);
    const badge = html.match(/<[^>]*data-testid="tube-start-countdown"[^>]*>/)?.[0] ?? "";
    expect(badge).toContain('role="status"');
    expect(badge).not.toContain("inset-0");
    expect(badge).toContain("top-");
    expect(html).toContain(">2<");
    expect(scene(makeGame(), null)).not.toContain("tube-start-countdown");
  });

  it("캐릭터는 112px, 튜브는 칸 수만큼 층층이(탈락자는 0개)", () => {
    let g = makeGame();
    g = { ...g, players: g.players.map((p, i) => (i === 0 ? { ...p, tubes: 7 } : i === 2 ? { ...p, tubes: 0, eliminatedAt: START + 1, attackWord: null, healWord: null } : p)) };
    const html = scene(g, null);
    expect(html).toContain("w-[112px]");
    expect(count(html, 'data-testid="tube-ring"')).toBe(7 + 4);
  });
});

describe("결과 화면", () => {
  it("순위표 + 타이틀 + 바로 다시 하기 + 로비로", () => {
    let g = makeGame();
    g = {
      ...g,
      players: g.players.map((p) => (p.playerId === A.playerId ? { ...p, tubes: 8 } : { ...p, tubes: 0, eliminatedAt: START + 30_000 })),
      winnerId: A.playerId,
      endReason: "rescue",
      endedAt: START + 40_000,
    };
    const html = renderToStaticMarkup(<TubeResult room={roomOf(B.playerId, g)} game={g} />);
    expect(html).toContain('data-testid="tube-result"');
    expect(html).toContain('data-testid="tube-rematch"');
    expect(html).toContain("바로 다시 하기");
    expect(html).toContain("로비로 가기");
    expect(html).toContain("구조 성공");
    expect(html).toContain("철수님이 구조됐어요");
    expect(count(html, 'data-testid="tube-rank"')).toBe(3);
  });
});

describe("문구 규칙", () => {
  it("화면 문구에 일대일 표기가 없다", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dirs = [join(__dirname), join(__dirname, "../../app/tube"), join(__dirname, "../../app/tube/[code]")];
    for (const dir of dirs) {
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))) {
        expect(readFileSync(join(dir, file), "utf8"), file).not.toContain(["1", "1"].join(":"));
      }
    }
  });
});
