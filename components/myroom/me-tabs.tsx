"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import { ME_TABS, markVisited, mePanelDomId, meTabDomId, type MeTabId } from "@/lib/myroom/tabs";
import { radioKeyIndex } from "@/lib/ui/radio-group";

/**
 * 내 정보 탭 줄(WAI-ARIA tabs). 화살표·Home·End 로 옮기면 바로 그 탭을 연다(자동 활성화).
 * 버튼은 소리 없는 키캡(.silentkey): 탭을 넘길 때마다 딸깍이지 않는다(오늘의 필사 탭과 같은 톤).
 */
export function MeTabList({
  tab,
  onSelect,
  label,
  className = "",
}: {
  tab: MeTabId;
  onSelect: (tab: MeTabId) => void;
  label: string;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = ME_TABS.findIndex((t) => t.id === tab);
    const next = radioKeyIndex(e.key, current, ME_TABS.length);
    if (next === null) return;
    e.preventDefault();
    onSelect(ME_TABS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label={label} className={`grid grid-cols-2 gap-2 sm:gap-3 ${className}`} onKeyDown={onKeyDown}>
      {ME_TABS.map((t, i) => {
        const selected = t.id === tab;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={meTabDomId(t.id)}
            aria-selected={selected}
            aria-controls={mePanelDomId(t.id)}
            tabIndex={selected ? 0 : -1}
            data-pressed={selected}
            onClick={() => onSelect(t.id)}
            className={silentKeycapClass(
              selected ? "primary" : "default",
              "md",
              `min-w-0 justify-center whitespace-nowrap font-hand text-xl lg:text-2xl ${selected ? "" : "text-muted"}`,
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 탭 패널들. 한 번 연 탭은 숨겨 둔 채 붙여 둬서 다시 와도 상태(불러온 기록·쓰던 닉네임)가 그대로다.
 * 아직 안 연 탭은 그리지 않는다: 꾸미기만 보는 사람은 기록을 불러오지 않는다.
 */
export function MeTabPanels({ tab, panels }: { tab: MeTabId; panels: Record<MeTabId, ReactNode> }) {
  const [visited, setVisited] = useState<readonly MeTabId[]>([tab]);
  // 주소(뒤로가기 포함)로 탭이 바뀌어도 그린 동안 바로 기억한다(이펙트 없이 렌더 중 갱신하는 React 패턴)
  const nextVisited = markVisited(visited, tab);
  if (nextVisited !== visited) setVisited(nextVisited);

  return ME_TABS.map((t) => {
    const selected = t.id === tab;
    return (
      <div
        key={t.id}
        role="tabpanel"
        id={mePanelDomId(t.id)}
        aria-labelledby={meTabDomId(t.id)}
        hidden={!selected}
        tabIndex={0}
        className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fg"
      >
        {nextVisited.includes(t.id) && <div className="flex flex-col gap-5 lg:gap-8">{panels[t.id]}</div>}
      </div>
    );
  });
}
