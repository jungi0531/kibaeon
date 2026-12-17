import { NextResponse, type NextRequest } from "next/server";
import { callbackRedirectUrl, safeNextPath } from "@/lib/auth/redirect";
import { createServerSupabase } from "@/lib/supabase/server";

/** 구글 OAuth 콜백: code → 세션 교환 후 안전한 next 경로로 이동 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const target = (path: string) =>
    callbackRedirectUrl({
      origin,
      forwardedHost: request.headers.get("x-forwarded-host"),
      isDev: process.env.NODE_ENV === "development",
      next: path,
    });

  const supabase = await createServerSupabase();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(target(next));
  }
  return NextResponse.redirect(target("/?login=failed"));
}
