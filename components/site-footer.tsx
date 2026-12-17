"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SketchRule } from "@/components/paper/sketch-panel";
import { linkClass } from "@/components/ui";
import { feedbackHref } from "@/lib/feedback/feedback";

/** 모든 화면 아래: 옅은 손그림 선 + 작은 링크 두 개 */
export function SiteFooter() {
  const pathname = usePathname();
  return (
    <footer className="mx-auto w-full max-w-6xl px-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:px-6">
      <SketchRule className="opacity-50" />
      <nav aria-label="사이트 안내" className="flex items-center justify-center gap-2 pt-3 text-xs lg:justify-end lg:px-2">
        <Link href={feedbackHref(pathname)} className={`${linkClass} text-xs`}>
          피드백
        </Link>
        <span aria-hidden className="text-muted">
          ·
        </span>
        <Link href="/privacy" className={`${linkClass} text-xs`}>
          개인정보 안내
        </Link>
      </nav>
    </footer>
  );
}
