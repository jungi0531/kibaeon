/**
 * 내 정보(/me) 탭: 꾸미기(기본) / 내 기록. 주소의 ?tab= 과 맞춘다.
 * 꾸미기는 기본 주소(/me) 그대로, 내 기록만 ?tab=records 를 붙인다.
 */
export const ME_TABS = [
  { id: "customize", label: "꾸미기" },
  { id: "records", label: "내 기록" },
] as const;

export type MeTabId = (typeof ME_TABS)[number]["id"];

export const DEFAULT_ME_TAB: MeTabId = "customize";

/** 주소에 쓰는 쿼리 이름 */
export const ME_TAB_PARAM = "tab";

const isMeTabId = (value: unknown): value is MeTabId => typeof value === "string" && ME_TABS.some((t) => t.id === value);

/** ?tab= 값(문자열·배열·없음 무엇이든) → 탭. 모르는 값은 기본(꾸미기) */
export const parseMeTab = (raw: unknown): MeTabId => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isMeTabId(value) ? value : DEFAULT_ME_TAB;
};

/** 지금 쿼리(location.search 꼴, ? 있어도 없어도) → 그 탭으로 옮긴 쿼리("" 또는 "?…"). 다른 쿼리는 그대로 둔다 */
export const meTabSearch = (currentSearch: string, tab: MeTabId): string => {
  const params = new URLSearchParams(currentSearch);
  params.delete(ME_TAB_PARAM);
  if (tab !== DEFAULT_ME_TAB) params.set(ME_TAB_PARAM, tab);
  const query = params.toString();
  return query ? `?${query}` : "";
};

export const meTabDomId = (tab: MeTabId): string => `me-tab-${tab}`;
export const mePanelDomId = (tab: MeTabId): string => `me-panel-${tab}`;

/** 한 번 연 탭 목록에 더한다. 이미 있으면 같은 배열을 돌려준다 */
export const markVisited = (visited: readonly MeTabId[], tab: MeTabId): readonly MeTabId[] =>
  visited.includes(tab) ? visited : [...visited, tab];
