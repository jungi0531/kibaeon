/** OAuth 로그인 후 돌아갈 경로 검증과 콜백 주소 만들기 */

const MAX_NEXT_LENGTH = 512;
export const CALLBACK_PATH = "/auth/callback";

/**
 * 같은 사이트의 절대 경로만 허용한다(오픈 리다이렉트 방지).
 * "/"로 시작하고, "//"·백슬래시·제어 문자·인코딩된 슬래시/백슬래시가 없어야 한다.
 */
export const safeNextPath = (next: string | null): string => {
  if (!next || next.length > MAX_NEXT_LENGTH) return "/";
  if (!next.startsWith("/") || next.startsWith("//")) return "/";
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return "/";
  if (/%(2f|5c)/i.test(next)) return "/";
  if (next === CALLBACK_PATH || next.startsWith(`${CALLBACK_PATH}?`) || next.startsWith(`${CALLBACK_PATH}/`)) return "/";
  return next;
};

const trimOrigin = (origin: string) => origin.replace(/\/+$/, "");

/** signInWithOAuth 의 redirectTo */
export const authCallbackUrl = (origin: string, next: string): string => {
  const safe = safeNextPath(next);
  const base = `${trimOrigin(origin)}${CALLBACK_PATH}`;
  return safe === "/" ? base : `${base}?next=${encodeURIComponent(safe)}`;
};

const HOST_PATTERN = /^[a-z0-9.-]+(:\d+)?$/i;

/** 콜백 처리 후 이동할 절대 주소. 배포 환경(프록시 뒤)에서는 x-forwarded-host 를 쓴다 */
export const callbackRedirectUrl = (args: {
  origin: string;
  forwardedHost: string | null;
  isDev: boolean;
  next: string;
}): string => {
  const path = safeNextPath(args.next);
  if (!args.isDev && args.forwardedHost && HOST_PATTERN.test(args.forwardedHost)) {
    return `https://${args.forwardedHost}${path}`;
  }
  return `${trimOrigin(args.origin)}${path}`;
};
