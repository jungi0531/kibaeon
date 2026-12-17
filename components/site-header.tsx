"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { withPreview } from "@/lib/auth/preview";
import { signInWithGoogle, signOut } from "@/lib/auth/store";
import { useAuth } from "./use-auth";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg";
const small = `rounded-lg border border-border px-2.5 py-1 text-sm transition-colors hover:border-fg lg:px-3 ${focus}`;

/** 모든 화면 위쪽: 로고 + 로그인 영역. 데모 모드에서는 로그인 영역을 숨긴다 */
export function SiteHeader() {
  const auth = useAuth();
  const pathname = usePathname();
  const preview = auth.status === "signedIn" && auth.preview;

  return (
    <div className="border-b border-border">
      <div className="mx-auto flex h-12 w-full max-w-6xl items-center justify-between gap-3 px-4 lg:h-14 lg:px-8">
        <Link href={withPreview("/", preview)} className={`rounded-md font-bold tracking-tight lg:text-lg ${focus}`}>
          키배온
        </Link>

        {auth.status === "signedOut" && (
          <button type="button" onClick={() => void signInWithGoogle(pathname)} className={small}>
            구글로 로그인
          </button>
        )}

        {auth.status === "signedIn" && (
          <nav aria-label="내 계정" className="flex min-w-0 items-center gap-2 lg:gap-3">
            <span className="max-w-24 truncate text-sm font-medium lg:max-w-48" title={auth.nickname}>
              {auth.nickname}
            </span>
            <Link href={withPreview("/me", preview)} className={small}>
              내 기록
            </Link>
            <button type="button" onClick={() => void signOut()} className={`${small} text-muted hover:text-fg`}>
              로그아웃
            </button>
          </nav>
        )}

        {auth.status === "loading" && <span aria-hidden className="h-7 w-20" />}
      </div>
    </div>
  );
}
