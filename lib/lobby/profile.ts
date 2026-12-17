/** 로비 캐릭터 카드에 보이는 이름·작은 기록. /me 와 같은 집계(summarize)를 쓴다 */
import { displayNickname } from "@/lib/auth/state";
import { summarize, type RecordEntry } from "@/lib/records/stats";

export interface StatItem {
  label: string;
  value: string;
  unit?: string;
}

const EMPTY = "—";

const withUnit = (label: string, value: string, unit: string | null): StatItem => (unit ? { label, value, unit } : { label, value });

/** records 가 null 이면(게스트·불러오는 중·실패) 모두 — */
export const lobbyStatItems = (records: readonly RecordEntry[] | null): StatItem[] => {
  if (records === null) {
    return ["최고 타수", "정확도", "전적", "기록"].map((label) => ({ label, value: EMPTY }));
  }
  const s = summarize(records);
  return [
    withUnit("최고 타수", s.bestWpm === null ? EMPTY : `${s.bestWpm}`, s.bestWpm === null ? null : "타/분"),
    withUnit("정확도", s.averageAccuracy === null ? EMPTY : `${s.averageAccuracy}`, s.averageAccuracy === null ? null : "%"),
    withUnit("전적", `${s.wins}승 ${s.losses}패`, s.draws ? `${s.draws}무` : null),
    withUnit("기록", `${s.total}`, "판"),
  ];
};

/**
 * 로그인 닉네임 > 게스트 닉네임 > 손님.
 * 로그인했는데 닉네임을 안 정했으면(signedIn.nickname === null) 게스트 닉네임도 실명도 아닌 '닉네임 없음'.
 */
export const lobbyDisplayName = (
  signedIn: { nickname: string | null } | null,
  guest: { nickname: string } | null | undefined,
): string => (signedIn ? displayNickname(signedIn.nickname) : (guest?.nickname ?? "손님"));
