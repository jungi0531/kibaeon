import { OFF, SOUND_PACKS } from "./packs";

export interface SoundSettings {
  /** 사운드팩 id 또는 "off" */
  pack: string;
  /** 0~1 */
  volume: number;
}

export const STORAGE_KEY = "kibaeon:sound";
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

/** 토글: 꺼져 있으면 기본 팩으로, 켜져 있으면 끔 */
export const toggledPack = (settings: SoundSettings): string =>
  settings.pack === OFF ? DEFAULT_SOUND_SETTINGS.pack : OFF;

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

const readRaw = (): string | null => {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

export const getSoundSettings = (): SoundSettings => {
  if (typeof window === "undefined") return DEFAULT_SOUND_SETTINGS;
  const raw = readRaw();
  if (!cached || cached.raw !== raw) cached = { raw, value: parseSoundSettings(raw) };
  return cached.value;
};

export const getServerSoundSettings = (): SoundSettings => DEFAULT_SOUND_SETTINGS;

export const setSoundSettings = (next: SoundSettings): void => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 불가(사파리 개인정보 보호 모드 등) — 무시
  }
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
