/**
 * 배터리 쟁탈전 단어 모음 2종: 일상(210), 사자성어(공용 데이터 lib/words/idioms.ts).
 * 완성형 한글만, 2개 팩 전체 합집합에서 중복 없음·접두어 충돌(b.startsWith(a)) 없음(테스트로 보증).
 * 정확히 일치하면 바로 제출되므로 어떤 조합으로 복수 선택해도 안전하다.
 */
import { IDIOM_WORDS } from "@/lib/words/idioms";

export type BatteryWordPackId = "daily" | "idiom";

export interface BatteryWordPack {
  readonly id: BatteryWordPackId;
  readonly label: string;
  readonly words: readonly string[];
}

export const DEFAULT_BATTERY_WORD_PACKS: readonly BatteryWordPackId[] = ["daily"];

export const BATTERY_WORDS: readonly string[] = [
  "사과", "포도", "수박", "딸기", "참외", "자두", "바나나", "토마토", "감자", "고구마",
  "오이", "호박", "버섯", "두부", "김치", "만두", "라면", "국수", "피자", "우유",
  "치즈", "과자", "사탕", "식빵", "카레", "주스", "보리차", "호두", "도토리", "고추",
  "마늘", "양파", "당근", "배추", "새우", "조개", "미역", "계란", "김밥", "비빔밥",
  "와플", "푸딩", "녹차", "레몬", "키위", "망고", "앵두", "대추", "의자", "소파",
  "베개", "이불", "거울", "시계", "우산", "가방", "지갑", "모자", "양말", "장갑",
  "치마", "바지", "구두", "단추", "안경", "수건", "비누", "치약", "칫솔", "냄비",
  "주전자", "접시", "숟가락", "젓가락", "화분", "커튼", "선풍기", "냉장고", "세탁기", "전화기",
  "라디오", "공책", "연필", "지우개", "가위", "도장", "편지", "달력", "열쇠", "자물쇠",
  "사다리", "바구니", "상자", "리본", "풍선", "하늘", "구름", "바다", "파도", "모래",
  "노을", "무지개", "햇살", "소나기", "눈사람", "나무", "꽃잎", "새싹", "열매", "나비",
  "개미", "거미", "매미", "잠자리", "별빛", "호수", "언덕", "바위", "단풍", "겨울",
  "여름", "가을", "봄비", "아침", "저녁", "새벽", "그늘", "바람", "이슬", "안개",
  "달님", "꽃밭", "번개", "고양이", "강아지", "토끼", "거북이", "오리", "하마", "기린",
  "사자", "호랑이", "여우", "다람쥐", "펭귄", "돌고래", "고래", "문어", "오징어", "참새",
  "비둘기", "까치", "부엉이", "병아리", "송아지", "코끼리", "원숭이", "두더지", "햄스터", "판다",
  "코알라", "너구리", "물개", "학교", "교실", "도서관", "시장", "공원", "놀이터", "약국",
  "우체국", "병원", "극장", "기차", "버스", "택시", "자전거", "비행기", "트럭", "보트",
  "지도", "터널", "등대", "정류장", "골목", "마을", "동네", "운동장", "체육관", "미술관",
  "빵집", "꽃집", "노래", "피아노", "기타", "그림", "동화", "인형", "블록", "퍼즐",
  "축구", "야구", "농구", "배구", "수영", "소풍", "선물", "생일", "미소", "웃음",
];

export const BATTERY_WORD_PACKS: readonly BatteryWordPack[] = [
  { id: "daily", label: "일상", words: BATTERY_WORDS },
  { id: "idiom", label: "사자성어", words: IDIOM_WORDS },
] as const;

export const ALL_BATTERY_WORDS: readonly string[] = BATTERY_WORD_PACKS.flatMap((p) => p.words);

const PACK_BY_ID: ReadonlyMap<BatteryWordPackId, BatteryWordPack> = new Map(BATTERY_WORD_PACKS.map((p) => [p.id, p]));
const ALL_WORD_SET: ReadonlySet<string> = new Set(ALL_BATTERY_WORDS);

export const isBatteryWordPackId = (value: unknown): value is BatteryWordPackId =>
  typeof value === "string" && PACK_BY_ID.has(value as BatteryWordPackId);

/** 유효한 팩만 정해진 순서로 중복 없이 정리. 비어 있거나 이상하면 ["daily"] 폴백 */
export const normalizeBatteryWordPacks = (packs: unknown): BatteryWordPackId[] => {
  if (!Array.isArray(packs)) return [...DEFAULT_BATTERY_WORD_PACKS];
  const picked = new Set<BatteryWordPackId>();
  for (const item of packs) {
    if (isBatteryWordPackId(item)) picked.add(item);
  }
  const ordered = BATTERY_WORD_PACKS.map((p) => p.id).filter((id) => picked.has(id));
  return ordered.length > 0 ? ordered : [...DEFAULT_BATTERY_WORD_PACKS];
};

/** 체크박스 토글: 복수 선택 가능, 마지막 남은 1개는 해제하지 않는다 */
export const toggleBatteryWordPack = (current: readonly BatteryWordPackId[], id: BatteryWordPackId): BatteryWordPackId[] => {
  const normalized = normalizeBatteryWordPacks(current);
  if (normalized.includes(id)) {
    if (normalized.length <= 1) return normalized;
    return normalized.filter((p) => p !== id);
  }
  return normalizeBatteryWordPacks([...normalized, id]);
};

/** 선택한 단어 모음의 합집합. 빈 배열이면 daily 폴백 */
export const getBatteryWordPool = (packIds: readonly BatteryWordPackId[]): readonly string[] => {
  const normalized = normalizeBatteryWordPacks(packIds);
  if (normalized.length === 1) return PACK_BY_ID.get(normalized[0])!.words;
  return normalized.flatMap((id) => PACK_BY_ID.get(id)!.words);
};

/** 화면 표시용 팩 라벨 목록 */
export const batteryWordPackLabels = (packIds: readonly BatteryWordPackId[]): string[] =>
  normalizeBatteryWordPacks(packIds).map((id) => PACK_BY_ID.get(id)!.label);

/** URL 쿼리 파라미터 직렬화: 기본값(["daily"])만이면 null */
export const serializeWordPacksParam = (packIds: readonly BatteryWordPackId[]): string | null => {
  const normalized = normalizeBatteryWordPacks(packIds);
  if (normalized.length === 1 && normalized[0] === "daily") return null;
  return normalized.join(",");
};

/** URL 쿼리 파라미터 파싱 */
export const parseWordPacksParam = (raw: string | string[] | null | undefined): BatteryWordPackId[] => {
  const value = Array.isArray(raw) ? raw.join(",") : raw;
  if (!value) return [...DEFAULT_BATTERY_WORD_PACKS];
  return normalizeBatteryWordPacks(value.split(",").map((s) => s.trim()));
};

/** 2개 팩 전체 합집합에 있는 단어인지(네트워크로 받은 단어 검증용) */
export const isBatteryWord = (value: unknown): value is string => typeof value === "string" && ALL_WORD_SET.has(value);
