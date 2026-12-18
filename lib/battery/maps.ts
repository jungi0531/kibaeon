/**
 * 배터리 쟁탈전 아레나 배경 맵 6종. 방장이 판을 시작할 때 하나를 골라 판 상태(mapId)에 실어 보내므로
 * 방 안의 모두가 같은 맵을 본다. 리매치 때는 직전 맵을 빼고 골라 같은 맵이 연달아 나오지 않게 한다.
 */
import type { Rng } from "./engine";

/** fallbackBg: 이미지가 오기 전 바탕. 색 값은 app/globals.css 의 테마 토큰(--color-map-*)에 둔다 */
export const BATTERY_MAPS = [
  { id: "desk", label: "충전 책상", imageSrc: "/images/battery/map-desk.webp", fallbackBg: "var(--color-map-desk)" },
  { id: "grid", label: "모눈 노트", imageSrc: "/images/battery/map-grid.webp", fallbackBg: "var(--color-map-grid)" },
  { id: "cafe", label: "레트로 작업대", imageSrc: "/images/battery/map-cafe.webp", fallbackBg: "var(--color-map-cafe)" },
  { id: "workshop", label: "레트로 전자 공방", imageSrc: "/images/battery/map-workshop.webp", fallbackBg: "var(--color-map-workshop)" },
  { id: "picnic", label: "햇살 피크닉", imageSrc: "/images/battery/map-picnic.webp", fallbackBg: "var(--color-map-picnic)" },
  { id: "board", label: "다락방 보드", imageSrc: "/images/battery/map-board.webp", fallbackBg: "var(--color-map-board)" },
] as const;

export type BatteryMapId = (typeof BATTERY_MAPS)[number]["id"];
export type BatteryMap = (typeof BATTERY_MAPS)[number];

/** 맵 정보가 없는 예전 판 상태에서 쓰는 맵 */
export const DEFAULT_BATTERY_MAP: BatteryMapId = "desk";

export const isBatteryMapId = (v: unknown): v is BatteryMapId => typeof v === "string" && BATTERY_MAPS.some((m) => m.id === v);

/** 맵 정보. 모르는 값이면 기본 맵 */
export const batteryMapOf = (id: unknown): BatteryMap => BATTERY_MAPS.find((m) => m.id === id) ?? BATTERY_MAPS[0];

/** 6종 중 하나. excludeId(직전 맵)가 있으면 그 맵을 뺀 나머지 5종 중에서 */
export const pickRandomBatteryMap = (excludeId?: BatteryMapId, rng: Rng = Math.random): BatteryMapId => {
  const pool = BATTERY_MAPS.filter((m) => m.id !== excludeId);
  const i = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[i].id;
};
