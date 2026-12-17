import * as Sentry from "@sentry/nextjs";

/** 서버·엣지 Sentry 초기화. NEXT_PUBLIC_SENTRY_DSN 이 없으면 꺼진 채로 초기화된다 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

/** 서버 컴포넌트·라우트·서버 액션에서 잡히지 않은 오류를 Sentry 로 보낸다(꺼져 있으면 아무것도 안 함) */
export const onRequestError = Sentry.captureRequestError;
