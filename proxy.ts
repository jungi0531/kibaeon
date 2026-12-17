import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

/**
 * 로그인 세션 갱신(Next 16 의 proxy, 예전 middleware).
 * 만료된 액세스 토큰을 새로 받아 쿠키에 다시 써 준다. Supabase 설정이 없으면(데모 모드) 아무것도 하지 않는다.
 */
export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();
  if (!config) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // 세션을 읽으면 필요할 때 토큰이 갱신된다(setAll 호출)
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // 정적 파일·이미지·소리·콜백은 건너뛴다
  matcher: ["/((?!_next/static|_next/image|favicon.ico|auth/callback|characters/|sounds/|.*\\.(?:png|jpg|jpeg|gif|svg|webp|wav|mp3)$).*)"],
};
