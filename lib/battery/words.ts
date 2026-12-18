/**
 * 배터리 쟁탈전 단어 모음 4종: 일상(210), 사자성어(100), CS·IT(100), 시사·경제(100).
 * 완성형 한글만, 4개 팩 전체 합집합에서 중복 없음·접두어 충돌(b.startsWith(a)) 없음(테스트로 보증).
 * 정확히 일치하면 바로 제출되므로 어떤 조합으로 복수 선택해도 안전하다.
 */
export type BatteryWordPackId = "daily" | "idiom" | "cs" | "economy";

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

const IDIOM_WORDS: readonly string[] = [
  "일석이조", "전화위복", "금상첨화", "다다익선", "유비무환", "동문서답", "새옹지마", "대기만성", "온고지신", "설상가상",
  "자업자득", "역지사지", "괄목상대", "고진감래", "사필귀정", "백발백중", "우공이산", "청출어람", "동고동락", "이심전심",
  "일취월장", "화룡점정", "천고마비", "초지일관", "살신성인", "동병상련", "외유내강", "내유외강", "인과응보", "권선징악",
  "주객전도", "어부지리", "다재다능", "진퇴양난", "사면초가", "고립무원", "풍전등화", "명약관화", "불철주야", "전전긍긍",
  "호시탐탐", "막상막하", "용호상박", "난형난제", "대동소이", "천차만별", "각양각색", "우이독경", "조삼모사", "아전인수",
  "유명무실", "허장성세", "과유불급", "신토불이", "임기응변", "형설지공", "주경야독", "박학다식", "언행일치", "지행합일",
  "솔선수범", "멸사봉공", "상부상조", "백년해로", "금슬상화", "부창부수", "화기애애", "만수무강", "무병장수", "승승장구",
  "파죽지세", "일사천리", "전광석화", "속전속결", "백전백승", "필사즉생", "배수지진", "와신상담", "절치부심", "각골난망",
  "결초보은", "수어지교", "죽마고우", "관포지교", "금란지교", "문경지교", "간담상조", "물아일체", "안분지족", "유유자적",
  "구사일생", "기사회생", "환골탈태", "상전벽해", "격세지감", "호접지몽", "일장춘몽", "남가일몽", "탁상공론", "마이동풍",
];

const CS_WORDS: readonly string[] = [
  "스레드", "인덱스", "데드락", "라우터", "소켓", "쿠키", "토큰", "힙정렬", "이진탐색", "스택",
  "프로세스", "해시맵", "해시함수", "컴파일러", "인터럽트", "파이프", "캐시", "버퍼", "커널", "드라이버",
  "포인터", "배열", "그래프", "이진트리", "트라이", "재귀", "분할정복", "탐욕법", "동적계획", "너비탐색",
  "깊이탐색", "병합정렬", "삽입정렬", "선택정렬", "버블정렬", "퀵정렬", "기수정렬", "위상정렬", "최단경로", "신장트리",
  "세마포어", "뮤텍스", "모니터", "스케줄러", "페이징", "세그먼트", "스왑", "임계구역", "경쟁상태", "기아상태",
  "컨텍스트", "시스템콜", "시그널", "데몬", "패킷", "프레임", "서브넷", "방화벽", "프록시", "도메인",
  "포트번호", "프로토콜", "스트림", "웹소켓", "세션", "미들웨어", "컨테이너", "도커", "클러스터", "레플리카",
  "샤딩", "트랜잭션", "정규화", "외래키", "기본키", "조인", "트리거", "커밋", "롤백", "직렬화",
  "역직렬화", "파싱", "렉서", "어셈블러", "링커", "로더", "클라우드", "서버리스", "브랜치", "리베이스",
  "디버깅", "리팩토링", "모듈", "패키지", "빌드", "배포", "파이썬", "자바", "리눅스", "유닉스",
];

const ECONOMY_WORDS: readonly string[] = [
  "인플레", "유동성", "기준금리", "환율", "무역수지", "채권", "배당금", "공매도", "시가총액", "경기침체",
  "양적완화", "기회비용", "한계효용", "독과점", "경상수지", "재정적자", "국채", "회사채", "금리인상", "금리인하",
  "물가지수", "소비심리", "실업률", "고용률", "최저임금", "실질임금", "명목임금", "가계부채", "기업부채", "신용등급",
  "담보대출", "신용대출", "연체율", "부도율", "예대마진", "예금금리", "대출금리", "콜금리", "국고채", "외환보유",
  "자본유출", "자본유입", "외국환", "기축통화", "통화량", "본원통화", "지급준비", "공개시장", "재정정책", "통화정책",
  "긴축재정", "확장재정", "추경예산", "세수부족", "조세부담", "직접세", "간접세", "법인세", "소득세", "부가세",
  "관세장벽", "보호무역", "자유무역", "수출규제", "공급망", "원자재", "국제유가", "천연가스", "반도체", "전기차",
  "내수시장", "수출기업", "코스피", "코스닥", "나스닥", "상장폐지", "유상증자", "무상증자", "자사주", "액면분할",
  "주가수익", "영업이익", "순이익", "매출액", "부채비율", "유보율", "손익분기", "현금흐름", "벤처투자", "유니콘",
  "경착륙", "디플레", "리세션", "버블붕괴", "핀테크", "연착륙", "경기부양", "공모주", "주주총회", "초인플레",
];

export const BATTERY_WORD_PACKS: readonly BatteryWordPack[] = [
  { id: "daily", label: "일상", words: BATTERY_WORDS },
  { id: "idiom", label: "사자성어", words: IDIOM_WORDS },
  { id: "cs", label: "CS·IT", words: CS_WORDS },
  { id: "economy", label: "시사·경제", words: ECONOMY_WORDS },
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

/** 4개 팩 전체 합집합에 있는 단어인지(네트워크로 받은 단어 검증용) */
export const isBatteryWord = (value: unknown): value is string => typeof value === "string" && ALL_WORD_SET.has(value);
