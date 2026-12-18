import { afterEach, describe, expect, it } from "vitest";
import type { LobbyEntry } from "@/lib/lobby/listing";
import { createDemoAdapter } from "./demo";
import type { LobbyChannel } from "./types";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const open: LobbyChannel[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((l) => l.leave()));
});

const entry = (over: Partial<LobbyEntry> = {}): LobbyEntry => ({
  code: "K7P2QX",
  hostNickname: "가나",
  character: "ieung",
  players: 1,
  phase: "waiting",
  updatedAt: Date.now(),
  ...over,
});

const connect = () => {
  const lobby = createDemoAdapter({ heartbeatMs: 20, timeoutMs: 80, settleMs: 5 }).lobby();
  open.push(lobby);
  const seen: LobbyEntry[][] = [];
  lobby.onEntries((l) => seen.push(l));
  return { lobby, seen };
};

describe("데모 로비 (BroadcastChannel)", () => {
  it("다른 탭이 알린 방이 목록에 보이고, 내 방도 내 목록에 보인다", async () => {
    const host = connect();
    const viewer = connect();
    host.lobby.advertise(entry());
    await wait(40);
    expect(viewer.seen.at(-1)?.map((e) => e.code)).toEqual(["K7P2QX"]);
    expect(host.seen.at(-1)?.map((e) => e.code)).toEqual(["K7P2QX"]);
  });

  it("나중에 들어온 탭도 이미 열린 방을 받는다", async () => {
    const host = connect();
    host.lobby.advertise(entry());
    await wait(10);
    const viewer = connect();
    await wait(15);
    expect(viewer.seen.at(-1)?.map((e) => e.code)).toEqual(["K7P2QX"]);
  });

  it("아무도 없으면 빈 목록을 한 번은 준다(불러오는 중에서 벗어나도록)", async () => {
    const viewer = connect();
    await wait(15);
    expect(viewer.seen.at(-1)).toEqual([]);
  });

  it("advertise(null) 이나 leave 하면 바로 빠진다", async () => {
    const host = connect();
    const viewer = connect();
    host.lobby.advertise(entry());
    await wait(30);
    host.lobby.advertise(null);
    await wait(10);
    expect(viewer.seen.at(-1)).toEqual([]);
    host.lobby.advertise(entry({ code: "BBBBBB" }));
    await wait(10);
    expect(viewer.seen.at(-1)?.map((e) => e.code)).toEqual(["BBBBBB"]);
    await host.lobby.leave();
    await wait(10);
    expect(viewer.seen.at(-1)).toEqual([]);
  });

  it("bye 없이 조용해진 탭의 방은 timeout 뒤 빠지고, 잘못된 값은 무시한다", async () => {
    const viewer = connect();
    const raw = new BroadcastChannel("kibaeon:lobby");
    raw.postMessage({ kind: "lobby-entry", id: "ghost", entry: entry({ code: "GHSTAA" }) });
    raw.postMessage({ kind: "lobby-entry", id: "bad", entry: { code: "nope" } });
    await wait(15);
    expect(viewer.seen.at(-1)?.map((e) => e.code)).toEqual(["GHSTAA"]);
    raw.close();
    await wait(150);
    expect(viewer.seen.at(-1)).toEqual([]);
  });
});
