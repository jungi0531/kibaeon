"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { MeView } from "@/components/myroom/me-view";
import { ME_TAB_PARAM, meTabSearch, parseMeTab, type MeTabId } from "@/lib/myroom/tabs";

/**
 * 내 정보: 탭은 주소(?tab=records)가 정한다 — 새로고침·공유·뒤로가기가 그대로 통한다.
 * 탭을 바꿀 때는 window.history.pushState 로 주소만 바꾼다(Next.js 라우터가 useSearchParams 에 반영, 서버 왕복 없음).
 * 그리기는 components/myroom/me-view.tsx (꾸미기: 캐릭터·닉네임·타건음 / 내 기록).
 */
export function MeClient() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const tab = parseMeTab(searchParams.get(ME_TAB_PARAM));

  const select = (next: MeTabId) => {
    if (next === tab) return;
    window.history.pushState(null, "", `${pathname}${meTabSearch(searchParams.toString(), next)}`);
  };

  return <MeView tab={tab} onSelect={select} />;
}
