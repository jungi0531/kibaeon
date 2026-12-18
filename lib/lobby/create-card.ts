/** 방 만들기 카드(로비 시트·모드별 홈)의 문구와 닉네임 영역 상태 (순수) */
import { needsNicknameSetup, signedInProfile, type AuthState } from "@/lib/auth/state";
import { normalizeNickname, type Guest } from "@/lib/duel/identity";

export type CreateMode = "duel" | "battery" | "quiz";

export const CREATE_MODES: readonly CreateMode[] = ["duel", "battery", "quiz"];

export const GUEST_INTRO = "방을 만들고 초대 링크를 친구에게 보내요. 회원가입은 필요 없어요.";
export const MEMBER_INTRO = "방을 만들고 초대 링크를 친구에게 보내요.";

/** 안내 문구: 로그인한 사람에게는 회원가입 이야기를 하지 않는다 */
export const createIntro = (auth: AuthState): string => (auth.status === "signedIn" ? MEMBER_INTRO : GUEST_INTRO);

/** 버튼 바로 위 닉네임 영역이 무엇을 보여 줄지 */
export type CreateIdentity =
  | { kind: "loading" }
  | { kind: "setup" }
  | { kind: "profile"; nickname: string }
  | { kind: "guest"; initial: string };

/** guest: undefined = 아직 모름(서버 렌더링), null = 저장된 닉네임 없음 */
export const createIdentity = (auth: AuthState, guest: Guest | null | undefined): CreateIdentity => {
  if (auth.status === "loading" || guest === undefined) return { kind: "loading" };
  if (needsNicknameSetup(auth)) return { kind: "setup" };
  const profile = signedInProfile(auth);
  if (profile) return { kind: "profile", nickname: profile.nickname };
  return { kind: "guest", initial: guest?.nickname ?? "" };
};

/** 제출할 때 쓸 닉네임. raw 는 폼의 nickname 값(외부 입력). 만들 수 없으면 null */
export const submittedNickname = (identity: CreateIdentity, raw: unknown): string | null => {
  if (identity.kind === "profile") return identity.nickname;
  if (identity.kind !== "guest" || typeof raw !== "string") return null;
  return normalizeNickname(raw) || null;
};

const CTA_LABEL: Record<CreateMode, string> = {
  duel: "맞대결 방 만들기",
  battery: "배터리 방 만들기",
  quiz: "퀴즈 방 만들기",
};

export const createCtaLabel = (mode: CreateMode): string => CTA_LABEL[mode];
