"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { GoogleIcon } from "@/components/paper/icons";
import { Keycap } from "@/components/paper/keycap";
import { silentKeycapClass } from "@/components/paper/keycap-class";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { signInWithGoogle } from "@/lib/auth/store";
import type { AuthState } from "@/lib/auth/state";
import { stampedDateSet, type DailyRecord } from "@/lib/daily/records";
import { radioKeyIndex } from "@/lib/ui/radio-group";
import { ArchiveList } from "./archive-list";
import { StampBoard } from "./stamp-board";

const TABS = [
  { id: "board", label: "출석 도장판" },
  { id: "archive", label: "필사 보관함" },
] as const;

type TabId = (typeof TABS)[number]["id"];

/** 출석 도장판 / 필사 보관함 탭(WAI-ARIA tabs: 화살표·Home·End 로 옮긴다) */
export function RecordsTabs({
  auth,
  records,
  todayKst,
  initialTab = "board",
}: {
  auth: AuthState;
  records: readonly DailyRecord[] | null;
  todayKst: string;
  initialTab?: TabId;
}) {
  const [tab, setTab] = useState<TabId>(initialTab);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const list = records ?? [];

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = TABS.findIndex((t) => t.id === tab);
    const next = radioKeyIndex(e.key, current, TABS.length);
    if (next === null) return;
    e.preventDefault();
    setTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <SketchPanel aria-label="내 필사 기록" className="flex flex-col gap-4 p-4 lg:p-6">
      <div role="tablist" aria-label="내 필사 기록" className="grid grid-cols-2 gap-2" onKeyDown={onKeyDown}>
        {TABS.map((t, i) => {
          const selected = t.id === tab;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-${t.id}-tab`}
              aria-selected={selected}
              aria-controls={`${baseId}-${t.id}-panel`}
              tabIndex={selected ? 0 : -1}
              data-pressed={selected}
              onClick={() => setTab(t.id)}
              className={silentKeycapClass(selected ? "primary" : "default", "sm", `font-hand text-lg ${selected ? "" : "text-muted"}`)}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <SaveHint auth={auth} />

      {TABS.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${baseId}-${t.id}-panel`}
          aria-labelledby={`${baseId}-${t.id}-tab`}
          hidden={t.id !== tab}
          tabIndex={0}
          className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fg"
        >
          {t.id === tab &&
            (t.id === "board" ? (
              <StampBoard stamped={stampedDateSet(list)} todayKst={todayKst} />
            ) : records === null && auth.status === "signedIn" ? (
              <p className="py-6 text-center text-muted">불러오는 중…</p>
            ) : (
              <ArchiveList records={list} />
            ))}
        </div>
      ))}
    </SketchPanel>
  );
}

/** 로그인 안 한 사람에게 기록 저장(선택) 안내. 로그인 벽은 아니다 */
function SaveHint({ auth }: { auth: AuthState }) {
  if (auth.status === "signedOut") {
    return (
      <div className="flex flex-col gap-2 rounded-lg border-2 border-dashed border-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted lg:text-base">로그인하면 출석 도장과 필사 기록이 저장돼요</p>
        <Keycap size="sm" onClick={() => void signInWithGoogle("/daily")} className="shrink-0">
          <GoogleIcon className="h-4 w-4" />
          구글로 로그인
        </Keycap>
      </div>
    );
  }
  if (auth.status === "disabled") {
    return <p className="text-sm text-muted">데모 모드에서는 기록이 저장되지 않아요.</p>;
  }
  return null;
}
