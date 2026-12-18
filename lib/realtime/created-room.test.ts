import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { shouldRememberJoinedRoom } from "./admission";
import { createdRoomKey, isCreatedFlag, isRoomMode } from "./created-room";

/** sessionStorage 흉내(Map) */
const fakeStorage = (): Storage => {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
};

/** 모듈의 메모리 폴백을 테스트마다 새로 */
const loadStore = async () => {
  vi.resetModules();
  return import("./created-room-store");
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createdRoomKey (순수 함수)", () => {
  it("모드·방 코드로 키를 만든다(코드는 정규화)", () => {
    expect(createdRoomKey("duel", "K7P2QX")).toBe("kibaeon:created-room:duel:K7P2QX");
    expect(createdRoomKey("battery", "k7p-2qx")).toBe("kibaeon:created-room:battery:K7P2QX");
    expect(createdRoomKey("quiz", " K7P2QX ")).toBe("kibaeon:created-room:quiz:K7P2QX");
  });

  it("모드마다 키가 다르다", () => {
    const keys = new Set(["duel", "battery", "quiz"].map((m) => createdRoomKey(m, "K7P2QX")));
    expect(keys.size).toBe(3);
  });

  it("모르는 모드나 잘못된 코드는 null", () => {
    expect(createdRoomKey("race", "K7P2QX")).toBeNull();
    expect(createdRoomKey(1, "K7P2QX")).toBeNull();
    expect(createdRoomKey("duel", "")).toBeNull();
    expect(createdRoomKey("duel", "ABC")).toBeNull();
    expect(createdRoomKey("duel", "K7P2Q0")).toBeNull(); // 0 은 코드 문자가 아니다
  });

  it("isRoomMode / isCreatedFlag", () => {
    expect(isRoomMode("quiz")).toBe(true);
    expect(isRoomMode("lobby")).toBe(false);
    expect(isCreatedFlag("1")).toBe(true);
    expect(isCreatedFlag(null)).toBe(false);
    expect(isCreatedFlag("0")).toBe(false);
  });
});

describe("created-room-store (기억·조회)", () => {
  it("기억한 방만 내가 만든 방이다", async () => {
    vi.stubGlobal("window", { sessionStorage: fakeStorage() });
    const store = await loadStore();
    expect(store.isCreatedRoom("duel", "K7P2QX")).toBe(false);
    store.rememberCreatedRoom("duel", "K7P2QX");
    expect(store.isCreatedRoom("duel", "K7P2QX")).toBe(true);
    expect(store.isCreatedRoom("duel", "AAAAAA")).toBe(false);
  });

  it("모드 간 격리: 대결로 만든 코드를 배터리·퀴즈로 보면 false", async () => {
    vi.stubGlobal("window", { sessionStorage: fakeStorage() });
    const store = await loadStore();
    store.rememberCreatedRoom("duel", "K7P2QX");
    expect(store.isCreatedRoom("battery", "K7P2QX")).toBe(false);
    expect(store.isCreatedRoom("quiz", "K7P2QX")).toBe(false);
  });

  it("같은 탭 새로고침(F5): 메모리가 비어도 sessionStorage 에서 찾는다", async () => {
    const session = fakeStorage();
    vi.stubGlobal("window", { sessionStorage: session });
    (await loadStore()).rememberCreatedRoom("battery", "K7P2QX");
    const reloaded = await loadStore(); // 새 페이지 = 새 모듈(메모리 비어 있음)
    expect(reloaded.isCreatedRoom("battery", "K7P2QX")).toBe(true);
    expect(session.getItem("kibaeon:created-room:battery:K7P2QX")).toBe("1");
  });

  it("sessionStorage 를 쓸 수 없으면 메모리로 기억한다", async () => {
    const broken: Storage = {
      ...fakeStorage(),
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    vi.stubGlobal("window", { sessionStorage: broken });
    const store = await loadStore();
    store.rememberCreatedRoom("quiz", "K7P2QX");
    expect(store.isCreatedRoom("quiz", "K7P2QX")).toBe(true);
    expect(store.isCreatedRoom("quiz", "AAAAAA")).toBe(false);
  });

  it("window 가 없어도(서버) 터지지 않는다", async () => {
    const store = await loadStore();
    store.rememberCreatedRoom("duel", "K7P2QX");
    expect(store.isCreatedRoom("duel", "K7P2QX")).toBe(true);
    expect(store.isCreatedRoom("duel", "AAAAAA")).toBe(false);
  });

  it("잘못된 코드는 기억하지 않는다", async () => {
    vi.stubGlobal("window", { sessionStorage: fakeStorage() });
    const store = await loadStore();
    store.rememberCreatedRoom("duel", "nope");
    expect(store.isCreatedRoom("duel", "nope")).toBe(false);
  });
});

describe("정상 입장한 방 기억하기(혼자 남아 새로고침해도 다시 들어가기)", () => {
  type Store = Awaited<ReturnType<typeof loadStore>>;
  /** 훅이 하는 일 그대로: 상태가 기억할 만하면 이 탭에 기억 */
  const onStatus = (store: Store, mode: "duel" | "battery" | "quiz", code: string, status: string) => {
    if (shouldRememberJoinedRoom(status)) store.rememberCreatedRoom(mode, code);
  };

  it("joined → 기억됨 → 새로고침(새 모듈)해도 isCreatedRoom true(빈 방이어도 재입장 허용)", async () => {
    const session = fakeStorage();
    vi.stubGlobal("window", { sessionStorage: session });
    const store = await loadStore();
    expect(store.isCreatedRoom("duel", "K7P2QX")).toBe(false); // 초대 링크로 처음 들어온 게스트
    onStatus(store, "duel", "K7P2QX", "connecting");
    expect(store.isCreatedRoom("duel", "K7P2QX")).toBe(false);
    onStatus(store, "duel", "K7P2QX", "joined");
    const reloaded = await loadStore(); // 방장이 나가 혼자 남은 뒤 새로고침
    expect(reloaded.isCreatedRoom("duel", "K7P2QX")).toBe(true);
  });

  it("connecting·full·not-found 는 기억하지 않는다: 들어간 적 없는 코드는 새로고침해도 여전히 차단", async () => {
    vi.stubGlobal("window", { sessionStorage: fakeStorage() });
    const store = await loadStore();
    onStatus(store, "duel", "ZZZZZZ", "connecting");
    onStatus(store, "duel", "ZZZZZZ", "not-found");
    onStatus(store, "battery", "K7P2QX", "connecting");
    onStatus(store, "battery", "K7P2QX", "full");
    const reloaded = await loadStore();
    expect(reloaded.isCreatedRoom("duel", "ZZZZZZ")).toBe(false);
    expect(reloaded.isCreatedRoom("battery", "K7P2QX")).toBe(false);
  });

  it("모드 간 격리: 배터리로 들어간 코드는 대결·퀴즈에서 들어간 방이 아니다", async () => {
    vi.stubGlobal("window", { sessionStorage: fakeStorage() });
    const store = await loadStore();
    onStatus(store, "battery", "K7P2QX", "joined");
    expect(store.isCreatedRoom("battery", "K7P2QX")).toBe(true);
    expect(store.isCreatedRoom("duel", "K7P2QX")).toBe(false);
    expect(store.isCreatedRoom("quiz", "K7P2QX")).toBe(false);
  });

  it("대결·배터리·퀴즈 훅 모두 joined 일 때 이 탭에 기억한다", () => {
    const root = join(__dirname, "..", "..");
    const cases = [
      ["components/duel/use-duel-room.ts", '"duel"'],
      ["components/battery/use-battery-room.ts", '"battery"'],
      ["components/quiz/use-quiz-room.ts", '"quiz"'],
    ] as const;
    for (const [file, mode] of cases) {
      const src = readFileSync(join(root, file), "utf8");
      expect(src, file).toContain("shouldRememberJoinedRoom(status)");
      expect(src, file).toContain(`rememberCreatedRoom(${mode}, code)`);
    }
  });
});
