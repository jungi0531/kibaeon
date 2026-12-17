import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

let client: SupabaseClient | null = null;

/**
 * 브라우저용 Supabase 클라이언트(싱글턴). 설정이 없으면(데모 모드) null.
 * 로그인 세션은 쿠키에 저장되어 서버(proxy·콜백)와 공유된다. Realtime 도 같은 클라이언트를 쓴다.
 */
export const getSupabaseClient = (): SupabaseClient | null => {
  const config = getSupabaseConfig();
  if (!config || typeof window === "undefined") return null;
  client ??= createBrowserClient(config.url, config.anonKey);
  return client;
};
