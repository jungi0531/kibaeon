"use client";

import Link from "next/link";
import { SoundToggle } from "@/components/sound-toggle";
import { linkClass } from "@/components/ui";
import { isDemoMode } from "@/lib/supabase/config";

export function DuelHeader({ title, backHref = "/" }: { title: string; backHref?: string }) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link href={backHref} className={linkClass}>
            ← {backHref === "/" ? "처음으로" : "뒤로"}
          </Link>
          <h1 className="truncate text-base font-semibold lg:text-xl">{title}</h1>
        </div>
        <SoundToggle />
      </div>
      {isDemoMode() && (
        <p className="w-fit rounded-md border border-border px-2 py-0.5 text-xs text-muted">
          데모 모드(같은 브라우저 탭끼리만 연결)
        </p>
      )}
    </header>
  );
}
