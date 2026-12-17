/**
 * 브라우저 로그인 상태 저장소 (useSyncExternalStore 용).
 * Supabase Auth(구글)만 쓴다. 판단 로직은 state.ts·nickname.ts 의 순수 함수에 있다.
 */
import type { User } from "@supabase/supabase-js";
import { normalizeNickname } from "@/lib/duel/identity";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isDemoMode } from "@/lib/supabase/config";
import { defaultNickname } from "./nickname";
import { PREVIEW_PROFILE, isPreviewEnabled } from "./preview";
import { authCallbackUrl } from "./redirect";
import { initialAuthState, parseProfileNickname, type AuthState } from "./state";

const listeners = new Set<() => void>();
let state: AuthState = initialAuthState(isDemoMode());
let started = false;

const setState = (next: AuthState) => {
  state = next;
  listeners.forEach((l) => l());
};

export const getAuthState = (): AuthState => state;
const serverState = initialAuthState(isDemoMode());
/** 서버 렌더링용(항상 같은 객체를 돌려줘야 한다) */
export const getServerAuthState = (): AuthState => serverState;

/** profiles 행을 읽고, 없으면 구글 이름으로 만든다. 테이블이 없거나 실패하면 기본 닉네임만 쓴다 */
const loadProfileNickname = async (user: User): Promise<string> => {
  const fallback = defaultNickname(user.user_metadata, user.email ?? null);
  const supabase = getSupabaseClient();
  if (!supabase) return fallback;
  try {
    const { data } = await supabase.from("profiles").select("nickname").eq("id", user.id).maybeSingle();
    const existing = parseProfileNickname(data);
    if (existing) return existing;
    await supabase.from("profiles").upsert({ id: user.id, nickname: fallback }, { onConflict: "id", ignoreDuplicates: true });
  } catch {
    // 무시: 기본 닉네임으로 진행
  }
  return fallback;
};

const applyUser = async (user: User | null) => {
  if (!user) {
    setState({ status: "signedOut" });
    return;
  }
  if (state.status === "signedIn" && state.userId === user.id) return;
  const nickname = await loadProfileNickname(user);
  setState({ status: "signedIn", userId: user.id, email: user.email ?? null, nickname, preview: false });
};

const start = () => {
  if (started || typeof window === "undefined") return;
  started = true;
  if (isPreviewEnabled(process.env.NODE_ENV, window.location.search)) {
    setState({ status: "signedIn", userId: PREVIEW_PROFILE.id, email: PREVIEW_PROFILE.email, nickname: PREVIEW_PROFILE.nickname, preview: true });
    return;
  }
  const supabase = getSupabaseClient();
  if (!supabase) return; // 데모 모드
  void supabase.auth.getUser().then(({ data }) => applyUser(data.user));
  supabase.auth.onAuthStateChange((_event, session) => {
    // 콜백 안에서 Supabase 를 바로 부르면 교착될 수 있어 다음 틱으로 미룬다
    setTimeout(() => void applyUser(session?.user ?? null), 0);
  });
};

export const subscribeAuth = (listener: () => void): (() => void) => {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
};

export const signInWithGoogle = async (nextPath: string): Promise<void> => {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: authCallbackUrl(window.location.origin, nextPath) },
  });
};

export const signOut = async (): Promise<void> => {
  if (state.status === "signedIn" && state.preview) {
    setState({ status: "signedOut" });
    return;
  }
  await getSupabaseClient()?.auth.signOut();
  setState({ status: "signedOut" });
};

/** 프로필 닉네임 바꾸기. 성공하면 true */
export const updateNickname = async (input: string): Promise<boolean> => {
  const nickname = normalizeNickname(input);
  if (!nickname || state.status !== "signedIn") return false;
  if (!state.preview) {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    const { error } = await supabase.from("profiles").upsert({ id: state.userId, nickname }, { onConflict: "id" });
    if (error) return false;
  }
  setState({ ...state, nickname });
  return true;
};
