/**
 * 브라우저 로그인 상태 저장소 (useSyncExternalStore 용).
 * Supabase Auth(구글)만 쓴다. 판단 로직은 state.ts·profile-nickname.ts 의 순수 함수에 있다.
 * 구글 실명(user_metadata)·이메일은 읽지 않는다. 닉네임은 사용자가 /welcome 에서 직접 정한다.
 */
import type { User } from "@supabase/supabase-js";
import { setCharacter } from "@/lib/character-store";
import type { CharacterId } from "@/lib/characters";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isDemoMode } from "@/lib/supabase/config";
import { PREVIEW_PROFILE, isPreviewEnabled } from "./preview";
import { nicknameSaveError, validateProfileNickname } from "./profile-nickname";
import { authCallbackUrl } from "./redirect";
import { initialAuthState, parseProfileRow, type AuthState, type ProfileRow } from "./state";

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

const NO_PROFILE: ProfileRow = { nickname: null, character: null };

type LoadResult = { known: true; profile: ProfileRow } | { known: false };

/**
 * 내 profiles 행(닉네임·캐릭터)을 읽는다. 행이 없으면 만들지 않고 '닉네임 없음'으로 둔다.
 * character 열이 아직 없는 DB(마이그레이션 전)면 닉네임만 다시 읽는다. 실패하면 '닉네임 없음'.
 */
const loadProfile = async (userId: string): Promise<LoadResult> => {
  const supabase = getSupabaseClient();
  if (!supabase) return { known: false };
  try {
    const full = await supabase.from("profiles").select("nickname, character").eq("id", userId).maybeSingle();
    if (!full.error) return { known: true, profile: parseProfileRow(full.data) };
    // character 열이 아직 없을 때만 닉네임만 다시 읽는다. 그 밖의 오류는 '모름'
    if (full.error.code !== "42703" && full.error.code !== "PGRST204") return { known: false };
    const basic = await supabase.from("profiles").select("nickname").eq("id", userId).maybeSingle();
    return basic.error ? { known: false } : { known: true, profile: parseProfileRow(basic.data) };
  } catch {
    return { known: false };
  }
};

const applyUser = async (user: User | null) => {
  if (!user) {
    setState({ status: "signedOut" });
    return;
  }
  if (state.status === "signedIn" && state.userId === user.id) return;
  const loaded = await loadProfile(user.id);
  const profile = loaded.known ? loaded.profile : NO_PROFILE;
  // 프로필에 저장한 캐릭터가 있으면 이 브라우저에도 쓴다
  if (profile.character) setCharacter(profile.character);
  setState({ status: "signedIn", userId: user.id, nickname: profile.nickname, preview: false, profileKnown: loaded.known });
};

const start = () => {
  if (started || typeof window === "undefined") return;
  started = true;
  if (isPreviewEnabled(process.env.NODE_ENV, window.location.search)) {
    setState({ status: "signedIn", userId: PREVIEW_PROFILE.id, nickname: PREVIEW_PROFILE.nickname, preview: true, profileKnown: true });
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

export type SaveNicknameResult = { ok: true; nickname: string } | { ok: false; error: string };

/** 프로필 닉네임 정하기·바꾸기(새 규칙: 2~12자, 한글·영문·숫자·밑줄). 내 행에만 upsert(RLS) */
export const updateNickname = async (input: string): Promise<SaveNicknameResult> => {
  const check = validateProfileNickname(input);
  if (!check.ok) return check;
  if (state.status !== "signedIn") return { ok: false, error: "로그인이 풀렸어요. 다시 로그인해 주세요." };
  const { nickname } = check;
  if (!state.preview) {
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: "지금은 저장할 수 없어요." };
    try {
      const { error } = await supabase.from("profiles").upsert({ id: state.userId, nickname }, { onConflict: "id" });
      // 다른 사람이 이미 쓰는 닉네임(대소문자 무시)이면 고유 인덱스가 막는다
      if (error) return { ok: false, error: nicknameSaveError(error) };
    } catch (error) {
      return { ok: false, error: nicknameSaveError(error) };
    }
  }
  setState({ ...state, nickname });
  return { ok: true, nickname };
};

/** 고른 캐릭터를 내 프로필에도 저장(로그인했을 때만, 실패는 조용히 무시). 프로필 행이 없으면 아무것도 안 한다 */
export const saveProfileCharacter = async (id: CharacterId): Promise<void> => {
  if (state.status !== "signedIn" || state.preview) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;
  try {
    await supabase.from("profiles").update({ character: id }).eq("id", state.userId);
  } catch {
    // 무시
  }
};
