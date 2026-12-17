"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/paper/logo";
import { keycapClass } from "@/components/paper/keycap-class";
import { SketchRule } from "@/components/paper/sketch-panel";
import { GoogleIcon } from "@/components/paper/icons";
import { withPreview } from "@/lib/auth/preview";
import { displayNickname } from "@/lib/auth/state";
import { signInWithGoogle, signOut } from "@/lib/auth/store";
import { SoundToggle } from "./sound-toggle";
import { useAuth } from "./use-auth";

const small = keycapClass("default", "sm", "font-medium");

/** 모든 화면 위쪽: 손글씨 로고 + 소리 + 로그인 영역. 데모 모드에서는 로그인 영역을 숨긴다 */
export function SiteHeader() {
  const auth = useAuth();
  const pathname = usePathname();
  const preview = auth.status === "signedIn" && auth.preview;

  return (
    <div>
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2 px-4 lg:h-18 lg:px-8">
        <Logo href={withPreview("/", preview)} />

        <div className="flex min-w-0 items-center gap-2 lg:gap-3">
          <SoundToggle />

          {(auth.status === "signedOut" || auth.status === "disabled") && (
            <Link href="/me" className={small}>
              마이룸
            </Link>
          )}

          {auth.status === "signedOut" && (
            <button type="button" onClick={() => void signInWithGoogle(pathname)} className={`${small} gap-1.5`}>
              <GoogleIcon className="h-4 w-4" />
              <span className="sm:hidden">로그인</span>
              <span className="hidden sm:inline">구글로 로그인</span>
            </button>
          )}

          {auth.status === "signedIn" && (
            <nav aria-label="내 계정" className="flex min-w-0 items-center gap-2 lg:gap-3">
              <span className={`hidden max-w-48 truncate text-sm font-medium lg:inline ${auth.nickname === null ? "text-muted" : ""}`}>
                {displayNickname(auth.nickname)}
              </span>
              <Link href={withPreview("/me", preview)} className={small}>
                마이룸
              </Link>
              <button type="button" onClick={() => void signOut()} className={`${small} text-muted`}>
                로그아웃
              </button>
            </nav>
          )}

          {auth.status === "loading" && <span aria-hidden className="h-9 w-20" />}
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-3 lg:px-6">
        <SketchRule />
      </div>
    </div>
  );
}
