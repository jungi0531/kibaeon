"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { nicknameSetupTarget } from "@/lib/auth/welcome";
import { useAuth } from "./use-auth";

/**
 * 로그인했는데 닉네임을 아직 안 정했으면 /welcome 으로 보낸다(지금 경로를 기억해 저장 뒤 돌아온다).
 * 게스트·로그아웃·불러오는 중·이미 /welcome 이면 아무것도 안 한다. 판단은 lib/auth/welcome.ts
 */
export function NicknameGuard() {
  const auth = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const target = nicknameSetupTarget(auth, `${pathname}${window.location.search}`);
    if (target) router.replace(target);
  }, [auth, pathname, router]);

  return null;
}
