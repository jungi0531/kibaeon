/** 키캡 캐릭터(ㅁ·ㅇ·ㅅ). 선택은 브라우저 localStorage 에만 둔다(프로필 컬럼 없음) */
export const CHARACTERS = [
  { id: "mieum", letter: "ㅁ", label: "미음이", src: "/characters/KEYCAP_01.png" },
  { id: "ieung", letter: "ㅇ", label: "이응이", src: "/characters/KEYCAP_02.png" },
  { id: "siot", letter: "ㅅ", label: "시옷이", src: "/characters/KEYCAP_03.png" },
] as const;

export type Character = (typeof CHARACTERS)[number];
export type CharacterId = Character["id"];

export const CHARACTER_STORAGE_KEY = "kibaeon:character";
export const DEFAULT_CHARACTER: CharacterId = CHARACTERS[0].id;

export const isCharacterId = (value: unknown): value is CharacterId =>
  typeof value === "string" && CHARACTERS.some((c) => c.id === value);

/** 저장소에서 읽은 값 → 캐릭터 id. 이상하면 기본값 */
export const parseCharacterId = (value: unknown): CharacterId => (isCharacterId(value) ? value : DEFAULT_CHARACTER);

export const characterById = (id: CharacterId): Character => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
