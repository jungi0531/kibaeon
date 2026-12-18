"use client";

import Link from "next/link";
import { ArrowLeftIcon } from "@/components/paper/icons";
import { linkClass, titleClass } from "@/components/ui";
import { isDemoMode } from "@/lib/supabase/config";

/** 페이지 제목 줄: 뒤로 가기 + 손글씨 제목 (소리 설정은 위쪽 머리말에 있다) */
export function DuelHeader({ title, backHref = "/", demoNote = true }: { title: string; backHref?: string; demoNote?: boolean }) {
  return (
    <header className="flex flex-col gap-2 typing:max-lg:hidden">
      <Link href={backHref} className={`${linkClass} w-fit`}>
        <ArrowLeftIcon className="h-4 w-4" />
        {backHref === "/" ? "로비로" : "뒤로"}
      </Link>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className={`${titleClass} text-3xl lg:text-5xl`}>{title}</h1>
        {demoNote && isDemoMode() && (
          <p className="w-fit rounded-md border-2 border-dashed border-border px-2 py-0.5 text-xs text-muted">
            데모 모드 · 같은 브라우저 탭끼리만 연결돼요
          </p>
        )}
      </div>
    </header>
  );
}
