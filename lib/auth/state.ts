/** 로그인 상태 타입과 선택자 (순수). 구글 실명·이메일은 상태에 담지 않는다 */
import { isCharacterId, type CharacterId } from "@/lib/characters";
import { isValidProfileNickname } from "./profile-nickname";

export interface SignedInState {
  status: "signedIn";
  userId: string;
  /** null = 아직 닉네임을 정하지 않음(/welcome 에서 정한다) */
  nickname: string | null;
  preview: boolean;
  /** false = 프로필을 읽지 못함(오류). 이때는 닉네임 설정으로 보내지 않는다 */
  profileKnown: boolean;
}

export type AuthState =
  | { status: "disabled" } // 데모 모드: 로그인 기능 없음
  | { status: "loading" }
  | { status: "signedOut" }
  | SignedInState;

export const NO_NICKNAME_LABEL = "닉네임 없음";

export const initialAuthState = (demoMode: boolean): AuthState =>
  demoMode ? { status: "disabled" } : { status: "loading" };

/** 로그인했고 닉네임을 정했을 때만 프로필 */
export const signedInProfile = (auth: AuthState): { nickname: string } | null =>
  auth.status === "signedIn" && auth.nickname !== null ? { nickname: auth.nickname } : null;

/** 로그인했는데 닉네임을 아직 정하지 않음 */
export const needsNicknameSetup = (auth: AuthState): boolean => auth.status === "signedIn" && auth.profileKnown && auth.nickname === null;

/** 실제 로그인이고 닉네임이 있을 때만 기록을 저장한다 */
export const canSaveRecords = (auth: AuthState): auth is SignedInState & { nickname: string } =>
  auth.status === "signedIn" && !auth.preview && auth.nickname !== null;

/** 화면에 보일 이름. 닉네임이 없으면 실명 대신 '닉네임 없음' */
export const displayNickname = (nickname: string | null): string => nickname ?? NO_NICKNAME_LABEL;

export interface ProfileRow {
  nickname: string | null;
  character: CharacterId | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** profiles 행(외부 입력). 없거나 규칙을 어기는 닉네임은 '아직 안 정함'(null) */
export const parseProfileRow = (row: unknown): ProfileRow => {
  if (!isRecord(row)) return { nickname: null, character: null };
  const { nickname, character } = row;
  return {
    nickname: typeof nickname === "string" && isValidProfileNickname(nickname) ? nickname : null,
    character: isCharacterId(character) ? character : null,
  };
};
