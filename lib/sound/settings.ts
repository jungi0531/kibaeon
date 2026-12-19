import { OFF, SOUND_PACKS } from "./packs";

export interface SoundSettings {
  /** 사운드팩 id 또는 "off" */
  pack: string;
  /** 0~1 */
  volume: number;
}

export const STORAGE_KEY = "kibaeon:sound";
/** 소리를 껐다 켤 때 돌아갈 직전 타건음. 기존 STORAGE_KEY 스키마(pack, volume)는 건드리지 않으려고 따로 둔다 */
export const LAST_PACK_STORAGE_KEY = "kibaeon:sound:last-pack";
export const DEFAULT_SOUND_SETTINGS: SoundSettings = { pack: SOUND_PACKS[0].id, volume: 0.3 };

const isKnownPack = (id: unknown): id is string =>
  typeof id === "string" && (id === OFF || SOUND_PACKS.some((p) => p.id === id));

/** localStorage 값 → 설정. 깨졌거나 모르는 값은 기본값으로. */
export const parseSoundSettings = (raw: string | null): SoundSettings => {
  if (!raw) return DEFAULT_SOUND_SETTINGS;
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof SoundSettings, unknown>>;
    const volume =
      typeof data.volume === "number" && Number.isFinite(data.volume)
        ? Math.min(1, Math.max(0, data.volume))
        : DEFAULT_SOUND_SETTINGS.volume;
    return { pack: isKnownPack(data.pack) ? data.pack : DEFAULT_SOUND_SETTINGS.pack, volume };
  } catch {
    return DEFAULT_SOUND_SETTINGS;
  }
};

const isRealPack = (id: unknown): id is string => typeof id === "string" && id !== OFF && isKnownPack(id);

/** 저장된 직전 타건음 → 팩 id. 없거나 깨졌거나 off·모르는 팩이면 기본(레트로) */
export const parseLastPack = (raw: string | null): string => (isRealPack(raw) ? raw : DEFAULT_SOUND_SETTINGS.pack);

/** 기억해 둘 팩: 켜진 실제 팩일 때만 그 id, 아니면 null */
export const rememberablePack = (settings: SoundSettings): string | null =>
  isRealPack(settings.pack) ? settings.pack : null;

/**
 * 저장할 때 기억해 둘 직전 타건음: 새 설정이 실제 팩이면 그 팩, 끄는 중이면 끄기 직전(prev) 팩.
 * 직전 팩 기억(LAST_PACK_STORAGE_KEY)이 생기기 전부터 쓰던 사람도 껐다 켜면 쓰던 팩으로 돌아오게 한다.
 */
export const lastPackToRemember = (prev: SoundSettings, next: SoundSettings): string | null =>
  rememberablePack(next) ?? rememberablePack(prev);

/** 토글: 꺼져 있으면 직전 타건음(없으면 기본 팩)으로, 켜져 있으면 끔 */
export const toggledPack = (settings: SoundSettings, lastPack: string = DEFAULT_SOUND_SETTINGS.pack): string =>
  settings.pack === OFF ? parseLastPack(lastPack) : OFF;

/** 소리 켜기/끄기. 음량은 그대로 */
export const toggleSoundSettings = (settings: SoundSettings, lastPack?: string): SoundSettings => ({
  ...settings,
  pack: toggledPack(settings, lastPack),
});

/** 음량 → 0~100 정수(슬라이더 값) */
export const volumePercent = (settings: SoundSettings): number => Math.round(settings.volume * 100);

/** 슬라이더 값 → 새 설정. 0~100으로 자르고, 숫자가 아니면 그대로 */
export const withVolumePercent = (settings: SoundSettings, percent: number): SoundSettings => {
  if (!Number.isFinite(percent)) return settings;
  return { ...settings, volume: Math.min(100, Math.max(0, percent)) / 100 };
};

// --- 브라우저 저장소 (useSyncExternalStore 용) ---

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: SoundSettings } | null = null;

const readKey = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeKey = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장 불가(사파리 개인정보 보호 모드 등) — 무시
  }
};

const readRaw = (): string | null => readKey(STORAGE_KEY);

export const getSoundSettings = (): SoundSettings => {
  if (typeof window === "undefined") return DEFAULT_SOUND_SETTINGS;
  const raw = readRaw();
  if (!cached || cached.raw !== raw) cached = { raw, value: parseSoundSettings(raw) };
  return cached.value;
};

export const getServerSoundSettings = (): SoundSettings => DEFAULT_SOUND_SETTINGS;

/** 소리를 다시 켤 때 돌아갈 직전 타건음 */
export const getLastSoundPack = (): string =>
  typeof window === "undefined" ? DEFAULT_SOUND_SETTINGS.pack : parseLastPack(readKey(LAST_PACK_STORAGE_KEY));

export const setSoundSettings = (next: SoundSettings): void => {
  const remember = lastPackToRemember(getSoundSettings(), next);
  writeKey(STORAGE_KEY, JSON.stringify(next));
  if (remember) writeKey(LAST_PACK_STORAGE_KEY, remember);
  listeners.forEach((listener) => listener());
};

export const subscribeSoundSettings = (listener: () => void): (() => void) => {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};
