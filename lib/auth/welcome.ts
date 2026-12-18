/** 닉네임 설정 화면(/welcome)으로 보낼지와 그 주소 (순수) */
import { safeNextPath } from "./redirect";
import { needsNicknameSetup, type AuthState } from "./state";

export const WELCOME_PATH = "/welcome";

const isPathOf = (path: string, base: string): boolean =>
  path === base || path.startsWith(`${base}?`) || path.startsWith(`${base}/`) || path.startsWith(`${base}#`);

/** 설정을 마치고 돌아갈 곳. 바깥 주소·설정 화면 자신은 로비로 */
export const welcomeReturnPath = (next: string | null): string => {
  const safe = safeNextPath(next);
  return isPathOf(safe, WELCOME_PATH) ? "/" : safe;
};

/** 설정 화면 주소. 돌아갈 곳이 로비면 next 를 붙이지 않는다 */
export const welcomeHref = (returnTo: string): string => {
  const next = welcomeReturnPath(returnTo);
  return next === "/" ? WELCOME_PATH : `${WELCOME_PATH}?next=${encodeURIComponent(next)}`;
};

/**
 * 로그인했는데 닉네임이 없으면 설정 화면 주소, 아니면 null.
 * currentPath 는 pathname + search. 이미 설정 화면이거나 로그인 콜백 중이면 보내지 않는다.
 */
export const nicknameSetupTarget = (auth: AuthState, currentPath: string): string | null => {
  if (!needsNicknameSetup(auth)) return null;
  if (isPathOf(currentPath, WELCOME_PATH) || isPathOf(currentPath, "/auth/callback")) return null;
  return welcomeHref(currentPath);
};
