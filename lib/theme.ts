/**
 * 화면 테마(시스템 / 라이트 / 다크).
 * - 고른 값은 localStorage("kibaeon-theme")에 둔다. 시스템은 저장값을 지운다.
 * - 적용은 <html data-theme="light|dark">. 시스템이면 속성을 지워 CSS 의 prefers-color-scheme 에 맡긴다(app/globals.css).
 * - 첫 페인트 전에는 THEME_BOOT_SCRIPT 가, 그 뒤에는 ThemeSync(components/settings/theme-sync.tsx)가 적용한다.
 */

export const THEME_MODES = ["system", "light", "dark"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type ResolvedTheme = Exclude<ThemeMode, "system">;

export const DEFAULT_THEME_MODE: ThemeMode = "system";
export const THEME_STORAGE_KEY = "kibaeon-theme";
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** 브라우저 크롬(주소창 등) 색 = 종이 바탕색(globals.css 의 --color-bg 와 같은 값) */
export const THEME_COLORS: Record<ResolvedTheme, string> = { light: "#f7f1e6", dark: "#2a251f" };

/** 직접 고를 수 있는 테마(data-theme 값이 되는 것) */
const MANUAL_THEMES: readonly ResolvedTheme[] = ["light", "dark"];
const isManualTheme = (value: unknown): value is ResolvedTheme =>
  MANUAL_THEMES.some((theme) => theme === value);

/** 저장값 → 모드. 없음·모르는 값·깨진 값은 시스템 */
export const parseThemeMode = (raw: unknown): ThemeMode => (isManualTheme(raw) ? raw : DEFAULT_THEME_MODE);

/** 실제로 보이는 테마. 시스템이면 prefers-color-scheme 결과를 따른다 */
export const resolveTheme = (mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme =>
  mode === "system" ? (systemPrefersDark ? "dark" : "light") : mode;

/** 다른 탭의 storage 이벤트가 테마와 관련 있나(clear 는 key 가 null) */
export const isThemeStorageEvent = (key: string | null): boolean => key === null || key === THEME_STORAGE_KEY;

// --- DOM 적용 ---

/** <html data-theme>: 라이트·다크는 달고, 시스템은 지운다 */
export const applyThemeAttribute = (root: { dataset: DOMStringMap }, mode: ThemeMode): void => {
  if (mode === "system") delete root.dataset.theme;
  else root.dataset.theme = mode;
};

/** 직접 고른 테마의 크롬 색. 시스템이면 null(layout 의 미디어별 theme-color 메타가 맡는다) */
export const themeColorOverride = (mode: ThemeMode): string | null => (mode === "system" ? null : THEME_COLORS[mode]);

export const THEME_COLOR_META_ID = "kibaeon-theme-color";

/**
 * 직접 고른 테마면 미디어 조건 없는 theme-color 메타를 <head> 맨 앞에 둔다
 * (브라우저는 조건이 맞는 첫 메타를 쓰므로 Next 의 미디어 메타보다 앞선다). 시스템이면 지운다.
 * Next 가 그리는 메타는 건드리지 않는다(하이드레이션·화면 이동 때 되돌려지지 않게).
 */
export const applyThemeColorMeta = (doc: Document, mode: ThemeMode): void => {
  const color = themeColorOverride(mode);
  const existing = doc.querySelector<HTMLMetaElement>(`meta#${THEME_COLOR_META_ID}`);
  if (color === null) {
    existing?.remove();
    return;
  }
  (existing ?? createThemeColorMeta(doc)).content = color;
};

const createThemeColorMeta = (doc: Document): HTMLMetaElement => {
  const meta = doc.createElement("meta");
  meta.id = THEME_COLOR_META_ID;
  meta.name = "theme-color";
  doc.head.prepend(meta);
  return meta;
};

/** data-theme + 크롬 색을 한 번에 */
export const applyTheme = (doc: Document, mode: ThemeMode): void => {
  applyThemeAttribute(doc.documentElement, mode);
  applyThemeColorMeta(doc, mode);
};

// --- 브라우저 저장소 (useSyncExternalStore 용) ---

const listeners = new Set<() => void>();

const readRaw = (): string | null => {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const getThemeMode = (): ThemeMode => (typeof window === "undefined" ? DEFAULT_THEME_MODE : parseThemeMode(readRaw()));

export const getServerThemeMode = (): ThemeMode => DEFAULT_THEME_MODE;

export const setThemeMode = (mode: ThemeMode): void => {
  if (typeof window === "undefined") return;
  try {
    if (mode === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
    else window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // 저장 불가(사파리 개인정보 보호 모드 등) — 이번 화면에서만 적용된다
  }
  listeners.forEach((listener) => listener());
};

export const subscribeThemeMode = (listener: () => void): (() => void) => {
  listeners.add(listener);
  const onStorage = (e: { key: string | null }) => {
    if (isThemeStorageEvent(e.key)) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

// --- 첫 페인트 전 인라인 스크립트 ---

/**
 * <head> 에 인라인으로 넣어 첫 페인트 전에 data-theme 을 단다(깜빡임 방지).
 * 판정 규칙은 parseThemeMode 와 같다: 저장값이 라이트·다크일 때만 달고, 그 외엔 지운다.
 * 저장소 접근 예외(사설 모드 등)는 삼켜서 페이지를 막지 않는다.
 */
export const THEME_BOOT_SCRIPT =
  `(function(){try{var d=document.documentElement.dataset,t=window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});` +
  `if(${JSON.stringify(MANUAL_THEMES)}.indexOf(t)>-1)d.theme=t;else delete d.theme}catch(e){}})()`;
