import { describe, expect, it } from "vitest";
import { createDuelState, type DuelState } from "@/lib/duel/machine";
import {
  LOBBY_REFRESH_MS,
  LOBBY_STALE_MS,
  advertisedEntry,
  canJoin,
  dropStaleEntries,
  lobbyEntriesFromPresence,
  lobbyPresenceOf,
  parseLobbyEntry,
  sameLobbyEntries,
  type LobbyEntry,
} from "./listing";

const NOW = 1_000_000;
const entry = (over: Partial<LobbyEntry> = {}): LobbyEntry => ({
  code: "K7P2QX",
  hostNickname: "가나",
  character: "ieung",
  players: 1,
  phase: "waiting",
  updatedAt: NOW - 1000,
  ...over,
});

describe("parseLobbyEntry (신뢰할 수 없는 presence 값 검증)", () => {
  it("올바른 값은 필요한 필드만 남긴다", () => {
    expect(parseLobbyEntry({ ...entry(), presence_ref: "r1", extra: 1 })).toEqual(entry());
  });

  it("닉네임 앞뒤 공백은 정리한다", () => {
    expect(parseLobbyEntry({ ...entry(), hostNickname: "  가나  " })?.hostNickname).toBe("가나");
  });

  it("방 코드가 형식에 맞지 않으면 버린다", () => {
    for (const code of ["", "k7p2qx", "K7P2Q", "K7P2QXX", "O0I1AA", 123]) {
      expect(parseLobbyEntry({ ...entry(), code })).toBeNull();
    }
  });

  it("닉네임은 1~12자", () => {
    expect(parseLobbyEntry({ ...entry(), hostNickname: "" })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), hostNickname: "   " })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), hostNickname: "가".repeat(13) })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), hostNickname: "가".repeat(12) })?.hostNickname).toBe("가".repeat(12));
    expect(parseLobbyEntry({ ...entry(), hostNickname: 7 })).toBeNull();
    // 제어·서식 문자는 빼고 본다
    expect(parseLobbyEntry({ ...entry(), hostNickname: "가\u202E나\u200B" })?.hostNickname).toBe("가나");
    expect(parseLobbyEntry({ ...entry(), hostNickname: "\u202E\u200B" })).toBeNull();
  });

  it("캐릭터·인원·상태·시각을 확인한다", () => {
    expect(parseLobbyEntry({ ...entry(), character: "pikachu" })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), players: 0 })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), players: 3 })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), players: 1.5 })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), players: 2 })?.players).toBe(2);
    expect(parseLobbyEntry({ ...entry(), phase: "finished" })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), phase: "playing" })?.phase).toBe("playing");
    expect(parseLobbyEntry({ ...entry(), updatedAt: Number.NaN })).toBeNull();
    expect(parseLobbyEntry({ ...entry(), updatedAt: "1" })).toBeNull();
  });

  it("객체가 아니면 null", () => {
    for (const v of [null, undefined, "x", 1, [entry()]]) expect(parseLobbyEntry(v)).toBeNull();
  });
});

describe("lobbyEntriesFromPresence (presenceState → 방 목록)", () => {
  it("빈 상태는 빈 목록", () => {
    expect(lobbyEntriesFromPresence({}, NOW)).toEqual([]);
  });

  it("presence key 별 배열을 펼치고 잘못된 값은 뺀다", () => {
    const state = {
      a: [{ ...entry({ code: "AAAAAA" }), presence_ref: "1" }],
      b: [{ nope: true }, entry({ code: "BBBBBB" })],
      c: [],
    };
    expect(lobbyEntriesFromPresence(state, NOW).map((e) => e.code).sort()).toEqual(["AAAAAA", "BBBBBB"]);
  });

  it("같은 방 코드는 updatedAt 이 가장 새로운 것만 남긴다(순서와 상관없이)", () => {
    const old = entry({ players: 1, updatedAt: NOW - 5000 });
    const fresh = entry({ players: 2, updatedAt: NOW - 100 });
    expect(lobbyEntriesFromPresence({ a: [fresh], b: [old] }, NOW)).toEqual([fresh]);
    expect(lobbyEntriesFromPresence({ a: [old], b: [fresh] }, NOW)).toEqual([fresh]);
  });

  it("오래된(LOBBY_STALE_MS 이상) 항목은 버린다. 경계값 포함", () => {
    const state = {
      a: [entry({ code: "AAAAAA", updatedAt: NOW - LOBBY_STALE_MS })],
      b: [entry({ code: "BBBBBB", updatedAt: NOW - LOBBY_STALE_MS + 1 })],
    };
    expect(lobbyEntriesFromPresence(state, NOW).map((e) => e.code)).toEqual(["BBBBBB"]);
  });

  it("갱신 15초·만료 90초: 백그라운드 탭 타이머가 1분으로 느려져도 살아 있고, 비정상 종료한 방은 2분 안에 사라진다", () => {
    expect(LOBBY_REFRESH_MS).toBe(15_000);
    expect(LOBBY_STALE_MS).toBe(90_000);
    // 백그라운드 탭은 타이머가 최대 60초 간격으로 스로틀된다(그 사이 갱신 한 번을 더 놓쳐도 살아 있게)
    expect(LOBBY_STALE_MS).toBeGreaterThan(60_000 + LOBBY_REFRESH_MS);
    expect(LOBBY_STALE_MS).toBeLessThan(120_000);
  });

  it("상대 시계가 빨라 미래 시각이어도 보여 준다", () => {
    expect(lobbyEntriesFromPresence({ a: [entry({ updatedAt: NOW + 60_000 })] }, NOW)).toHaveLength(1);
  });

  it("대기중 먼저, 그다음 최신순, 같으면 코드순", () => {
    const state = {
      a: [entry({ code: "AAAAAA", phase: "playing", players: 2, updatedAt: NOW - 10 })],
      b: [entry({ code: "BBBBBB", phase: "waiting", updatedAt: NOW - 500 })],
      c: [entry({ code: "CCCCCC", phase: "waiting", updatedAt: NOW - 20 })],
      d: [entry({ code: "DDDDDD", phase: "waiting", updatedAt: NOW - 20 })],
    };
    expect(lobbyEntriesFromPresence(state, NOW).map((e) => e.code)).toEqual(["CCCCCC", "DDDDDD", "BBBBBB", "AAAAAA"]);
  });
});

describe("dropStaleEntries (캐시된 목록을 지금 시각으로 다시 거르기)", () => {
  it("LOBBY_STALE_MS 이상 지난 항목만 뺀다(순서 유지, 경계값 포함)", () => {
    const list = [entry({ code: "AAAAAA", updatedAt: NOW - 10 }), entry({ code: "BBBBBB", updatedAt: NOW - LOBBY_STALE_MS })];
    expect(dropStaleEntries(list, NOW).map((e) => e.code)).toEqual(["AAAAAA"]);
    expect(dropStaleEntries(list, NOW - 1).map((e) => e.code)).toEqual(["AAAAAA", "BBBBBB"]);
  });

  it("빈 목록은 빈 목록", () => {
    expect(dropStaleEntries([], NOW)).toEqual([]);
  });
});

describe("sameLobbyEntries (목록이 바뀌었는지)", () => {
  it("같은 순서·같은 값이면 true", () => {
    expect(sameLobbyEntries([entry()], [entry()])).toBe(true);
    expect(sameLobbyEntries([], [])).toBe(true);
  });

  it("길이·순서·값이 다르면 false", () => {
    const a = entry({ code: "AAAAAA" });
    const b = entry({ code: "BBBBBB" });
    expect(sameLobbyEntries([a], [a, b])).toBe(false);
    expect(sameLobbyEntries([a, b], [b, a])).toBe(false);
    expect(sameLobbyEntries([a], [{ ...a, players: 2 }])).toBe(false);
    expect(sameLobbyEntries([a], [{ ...a, updatedAt: a.updatedAt + 1 }])).toBe(false);
  });
});

describe("canJoin", () => {
  it("대기중이고 한 자리가 비어 있을 때만", () => {
    expect(canJoin(entry())).toBe(true);
    expect(canJoin(entry({ players: 2 }))).toBe(false);
    expect(canJoin(entry({ phase: "playing" }))).toBe(false);
    expect(canJoin(entry({ phase: "playing", players: 1 }))).toBe(false);
  });
});

describe("lobbyPresenceOf (대결 상태 → 로비에 보일 인원·상태)", () => {
  const member = (playerId: string, joinedAt: number) => ({ playerId, nickname: playerId, ready: false, joinedAt, round: 0 });
  const joined = (over: Partial<DuelState> = {}): DuelState => ({
    ...createDuelState("pa-000001"),
    members: [member("pa-000001", 1)],
    ...over,
  });

  it("혼자 대기실에 있으면 1명 대기중", () => {
    expect(lobbyPresenceOf(joined())).toEqual({ joined: true, players: 1, phase: "waiting" });
  });

  it("두 명이면 2, 세 명 이상이어도 2 로 자른다", () => {
    expect(lobbyPresenceOf(joined({ members: [member("pa-000001", 1), member("pb-000002", 2)] })).players).toBe(2);
    const three = [member("pa-000001", 1), member("pb-000002", 2), member("pc-000003", 3)];
    expect(lobbyPresenceOf(joined({ members: three })).players).toBe(2);
  });

  it("카운트다운·경기·판 사이 화면은 게임중", () => {
    for (const phase of ["countdown", "playing", "between"] as const) {
      expect(lobbyPresenceOf(joined({ phase }))).toMatchObject({ joined: true, phase: "playing" });
    }
  });

  it("경기가 끝난 방(finished)은 로비에 올리지 않는다(advertisedEntry === null)", () => {
    const finished = lobbyPresenceOf(joined({ phase: "finished" }));
    expect(finished.joined).toBe(false);
    expect(advertisedEntry({ ...finished, code: "K7P2QX", hostNickname: "가나", character: "mieum", now: 1 })).toBeNull();
  });

  it("끝난 뒤 대기실로 돌아오면 다시 대기중, 다시 하기로 새 판이면 다시 게임중", () => {
    expect(lobbyPresenceOf(joined({ phase: "lobby" }))).toMatchObject({ joined: true, phase: "waiting" });
    expect(lobbyPresenceOf(joined({ phase: "countdown" }))).toMatchObject({ joined: true, phase: "playing" });
  });

  it("아직 입장 전이거나 정원 초과로 튕기면 joined=false", () => {
    expect(lobbyPresenceOf(joined({ members: [] })).joined).toBe(false);
    const full = [member("px-000001", 0), member("py-000002", 1), member("pa-000001", 2)];
    expect(lobbyPresenceOf(joined({ members: full })).joined).toBe(false);
  });
});

describe("advertisedEntry (로비에 알릴 항목)", () => {
  const base = {
    code: "K7P2QX",
    hostNickname: "가나",
    character: "siot" as const,
    joined: true,
    players: 1 as const,
    phase: "waiting" as const,
    now: NOW,
  };

  it("필드를 모아 지금 시각을 붙인다", () => {
    expect(advertisedEntry(base)).toEqual({
      code: "K7P2QX",
      hostNickname: "가나",
      character: "siot",
      players: 1,
      phase: "waiting",
      updatedAt: NOW,
    });
  });

  it("방에 들어가 있지 않으면 알리지 않는다", () => {
    expect(advertisedEntry({ ...base, joined: false })).toBeNull();
  });

  it("방 코드가 이상하거나 닉네임이 비어 있으면 알리지 않는다, 길면 12자로", () => {
    expect(advertisedEntry({ ...base, code: "nope" })).toBeNull();
    expect(advertisedEntry({ ...base, hostNickname: "  " })).toBeNull();
    expect(advertisedEntry({ ...base, hostNickname: "가".repeat(20) })?.hostNickname).toBe("가".repeat(12));
  });

  it("만든 값은 parseLobbyEntry 를 통과한다(왕복)", () => {
    const e = advertisedEntry({ ...base, players: 2, phase: "playing" });
    expect(parseLobbyEntry(e)).toEqual(e);
  });
});
