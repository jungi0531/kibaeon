/** Supabase 공개 설정. 둘 다 있어야 실제 실시간 연결을 쓰고, 없으면 데모 모드 */
export const getSupabaseConfig = (): { url: string; anonKey: string } | null => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
};

export const isDemoMode = (): boolean => getSupabaseConfig() === null;
