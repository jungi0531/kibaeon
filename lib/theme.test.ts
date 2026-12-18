import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_THEME_MODE,
  THEME_BOOT_SCRIPT,
  THEME_COLORS,
  THEME_COLOR_META_ID,
  THEME_MODES,
  THEME_STORAGE_KEY,
  applyThemeAttribute,
  applyThemeColorMeta,
  getServerThemeMode,
  getThemeMode,
  isThemeStorageEvent,
  parseThemeMode,
  resolveTheme,
  setThemeMode,
  subscribeThemeMode,
  themeColorOverride,
} from "./theme";

/** 가짜 localStorage. throws 면 모든 접근이 예외(사파리 개인정보 보호 모드 흉내) */
const fakeStorage = (initial: Record<string, string> = {}, throws = false) => {
  const data = new Map(Object.entries(initial));
  const guard = () => {
    if (throws) throw new Error("SecurityError");
  };
  return {
    data,
    getItem: (k: string): string | null => {
      guard();
      return data.get(k) ?? null;
    },
    setItem: (k: string, v: string): void => {
      guard();
      data.set(k, v);
    },
    removeItem: (k: string): void => {
      guard();
      data.delete(k);
    },
  };
};

/** 가짜 window: localStorage + storage 이벤트 리스너 */
const fakeWindow = (storage: ReturnType<typeof fakeStorage>) => {
  const handlers = new Set<(e: { key: string | null }) => void>();
  return {
    localStorage: storage,
    addEventListener: (_type: "storage", h: (e: { key: string | null }) => void) => void handlers.add(h),
    removeEventListener: (_type: "storage", h: (e: { key: string | null }) => void) => void handlers.delete(h),
    fire: (key: string | null) => handlers.forEach((h) => h({ key })),
    handlerCount: () => handlers.size,
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("테마 모드 상수", () => {
  it("시스템·라이트·다크 세 가지, 기본은 시스템", () => {
    expect(THEME_MODES).toEqual(["system", "light", "dark"]);
    expect(DEFAULT_THEME_MODE).toBe("system");
    expect(THEME_STORAGE_KEY).toBe("kibaeon-theme");
  });
  it("브라우저 크롬 색은 기존 종이 색", () => {
    expect(THEME_COLORS).toEqual({ light: "#f7f1e6", dark: "#2a251f" });
  });
});

describe("parseThemeMode", () => {
  it("저장된 값 복원", () => {
    expect(parseThemeMode("light")).toBe("light");
    expect(parseThemeMode("dark")).toBe("dark");
    expect(parseThemeMode("system")).toBe("system");
  });
  it("없음·모르는 값·깨진 값은 시스템", () => {
    expect(parseThemeMode(null)).toBe("system");
    expect(parseThemeMode(undefined)).toBe("system");
    expect(parseThemeMode("")).toBe("system");
    expect(parseThemeMode("Dark")).toBe("system");
    expect(parseThemeMode('"dark"')).toBe("system");
    expect(parseThemeMode("sepia")).toBe("system");
    expect(parseThemeMode(1)).toBe("system");
    expect(parseThemeMode({ mode: "dark" })).toBe("system");
  });
});

describe("resolveTheme (실제로 보이는 테마)", () => {
  it("직접 고르면 시스템 설정과 상관없이 그대로", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
  });
  it("시스템이면 prefers-color-scheme 를 따른다", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("applyThemeAttribute (data-theme)", () => {
  it("라이트·다크는 속성을 단다", () => {
    const root = { dataset: {} as DOMStringMap };
    applyThemeAttribute(root, "light");
    expect(root.dataset.theme).toBe("light");
    applyThemeAttribute(root, "dark");
    expect(root.dataset.theme).toBe("dark");
  });
  it("시스템은 속성을 지운다(값이 빈 문자열로 남지 않게)", () => {
    const root = { dataset: { theme: "dark" } as DOMStringMap };
    applyThemeAttribute(root, "system");
    expect("theme" in root.dataset).toBe(false);
  });
  it("다른 data-* 속성은 건드리지 않는다", () => {
    const root = { dataset: { typing: "" } as DOMStringMap };
    applyThemeAttribute(root, "dark");
    applyThemeAttribute(root, "system");
    expect(root.dataset).toEqual({ typing: "" });
  });
});

describe("themeColorOverride / applyThemeColorMeta (브라우저 크롬 색)", () => {
  it("직접 고른 테마만 덮어쓰고, 시스템이면 layout 의 미디어 메타에 맡긴다", () => {
    expect(themeColorOverride("light")).toBe(THEME_COLORS.light);
    expect(themeColorOverride("dark")).toBe(THEME_COLORS.dark);
    expect(themeColorOverride("system")).toBeNull();
  });

  /** head 맨 앞에 끼우는 메타 하나만 흉내 낸 가짜 document */
  const fakeDoc = () => {
    type Meta = { id: string; name: string; content: string; remove: () => void };
    const head: Meta[] = [{ id: "", name: "theme-color", content: "next", remove: () => {} }];
    const doc = {
      head: { prepend: (m: Meta) => void head.unshift(m) },
      querySelector: (selector: string) => head.find((m) => selector === `meta#${m.id}`) ?? null,
      createElement: () => {
        const m: Meta = { id: "", name: "", content: "", remove: () => void head.splice(head.indexOf(m), 1) };
        return m;
      },
    };
    return { head, doc: doc as unknown as Document };
  };

  it("다크를 고르면 맨 앞에 theme-color 메타를 하나 만들고, 다시 골라도 하나만", () => {
    const { head, doc } = fakeDoc();
    applyThemeColorMeta(doc, "dark");
    expect(head[0]).toMatchObject({ id: THEME_COLOR_META_ID, name: "theme-color", content: THEME_COLORS.dark });
    applyThemeColorMeta(doc, "light");
    expect(head.filter((m) => m.id === THEME_COLOR_META_ID)).toHaveLength(1);
    expect(head[0].content).toBe(THEME_COLORS.light);
  });
  it("시스템으로 돌아가면 만든 메타만 지운다", () => {
    const { head, doc } = fakeDoc();
    applyThemeColorMeta(doc, "dark");
    applyThemeColorMeta(doc, "system");
    expect(head).toHaveLength(1);
    expect(head[0].content).toBe("next");
    expect(() => applyThemeColorMeta(doc, "system")).not.toThrow();
  });
});

describe("isThemeStorageEvent (다른 탭)", () => {
  it("테마 키가 바뀌었거나 저장소가 통째로 지워졌을 때(null)만", () => {
    expect(isThemeStorageEvent(THEME_STORAGE_KEY)).toBe(true);
    expect(isThemeStorageEvent(null)).toBe(true);
    expect(isThemeStorageEvent("kibaeon:sound")).toBe(false);
    expect(isThemeStorageEvent("")).toBe(false);
  });
});

describe("저장소 (useSyncExternalStore 용)", () => {
  it("서버(window 없음)에서는 시스템", () => {
    expect(getThemeMode()).toBe("system");
    expect(getServerThemeMode()).toBe("system");
    expect(() => setThemeMode("dark")).not.toThrow();
  });

  it("저장 → 복원, 이상한 값은 시스템", () => {
    const storage = fakeStorage();
    vi.stubGlobal("window", fakeWindow(storage));
    expect(getThemeMode()).toBe("system");
    setThemeMode("dark");
    expect(storage.data.get(THEME_STORAGE_KEY)).toBe("dark");
    expect(getThemeMode()).toBe("dark");
    setThemeMode("light");
    expect(getThemeMode()).toBe("light");
    storage.data.set(THEME_STORAGE_KEY, "neon");
    expect(getThemeMode()).toBe("system");
  });

  it("시스템을 고르면 저장값을 지운다", () => {
    const storage = fakeStorage({ [THEME_STORAGE_KEY]: "dark" });
    vi.stubGlobal("window", fakeWindow(storage));
    setThemeMode("system");
    expect(storage.data.has(THEME_STORAGE_KEY)).toBe(false);
    expect(getThemeMode()).toBe("system");
  });

  it("저장소 접근이 막혀도(사설 모드) 예외 없이 시스템", () => {
    const storage = fakeStorage({}, true);
    vi.stubGlobal("window", fakeWindow(storage));
    expect(getThemeMode()).toBe("system");
    expect(() => setThemeMode("dark")).not.toThrow();
  });

  it("같은 탭 변경과 다른 탭 storage 이벤트(키·clear)를 알리고, 해제하면 그친다", () => {
    const win = fakeWindow(fakeStorage());
    vi.stubGlobal("window", win);
    const listener = vi.fn();
    const unsubscribe = subscribeThemeMode(listener);

    setThemeMode("dark");
    expect(listener).toHaveBeenCalledTimes(1);
    win.fire(THEME_STORAGE_KEY);
    win.fire(null);
    expect(listener).toHaveBeenCalledTimes(3);
    win.fire("kibaeon:sound");
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    expect(win.handlerCount()).toBe(0);
    setThemeMode("light");
    win.fire(THEME_STORAGE_KEY);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

describe("THEME_BOOT_SCRIPT (첫 페인트 전 인라인 스크립트)", () => {
  const run = (storage: ReturnType<typeof fakeStorage>, dataset: DOMStringMap = {}) => {
    const document = { documentElement: { dataset } };
    new Function("window", "document", THEME_BOOT_SCRIPT)({ localStorage: storage }, document);
    return dataset;
  };

  it("저장값이 라이트·다크면 data-theme 을 단다", () => {
    expect(run(fakeStorage({ [THEME_STORAGE_KEY]: "light" })).theme).toBe("light");
    expect(run(fakeStorage({ [THEME_STORAGE_KEY]: "dark" })).theme).toBe("dark");
  });
  it("시스템·없음·이상한 값이면 속성을 지운다", () => {
    for (const raw of ["system", "neon", "", "DARK"]) {
      expect("theme" in run(fakeStorage({ [THEME_STORAGE_KEY]: raw }), { theme: "dark" })).toBe(false);
    }
    expect("theme" in run(fakeStorage(), { theme: "light" })).toBe(false);
  });
  it("다른 키의 값은 보지 않는다", () => {
    expect("theme" in run(fakeStorage({ "kibaeon:sound": "dark" }))).toBe(false);
  });
  it("저장소 접근 예외에도 던지지 않는다", () => {
    expect(() => run(fakeStorage({}, true))).not.toThrow();
    expect(() => new Function("window", "document", THEME_BOOT_SCRIPT)({}, {})).not.toThrow();
  });
  it("짧고, 저장 키는 lib 상수와 같다", () => {
    expect(THEME_BOOT_SCRIPT.length).toBeLessThan(400);
    expect(THEME_BOOT_SCRIPT).toContain(JSON.stringify(THEME_STORAGE_KEY));
    expect(THEME_BOOT_SCRIPT).not.toContain("</");
  });
});
