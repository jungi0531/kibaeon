/**
 * Sentry 초기화 옵션 (순수). 브라우저·서버·엣지가 같이 쓴다.
 * - NEXT_PUBLIC_SENTRY_DSN 이 없으면 꺼진 채로 둔다(아무것도 보내지 않음).
 * - 개인정보 보호: sendDefaultPii 끔(IP·쿠키·사용자 정보 안 보냄), 세션 리플레이 안 씀.
 */

export const SENTRY_TRACES_SAMPLE_RATE = 0.1;

export interface SentryOptions {
  dsn: string | undefined;
  enabled: boolean;
  tracesSampleRate: number;
  sendDefaultPii: false;
  replaysSessionSampleRate: 0;
  replaysOnErrorSampleRate: 0;
}

export const sentryOptions = (rawDsn: string | undefined): SentryOptions => {
  const dsn = rawDsn?.trim() ?? "";
  return {
    dsn: dsn === "" ? undefined : dsn,
    enabled: dsn !== "",
    tracesSampleRate: SENTRY_TRACES_SAMPLE_RATE,
    sendDefaultPii: false,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
  };
};
