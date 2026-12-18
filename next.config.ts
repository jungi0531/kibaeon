import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

// 소스맵 업로드는 하지 않는다(Sentry 인증 토큰 없음). 업로드가 꺼져 있으면 빌드는 그대로 진행된다.
export default withSentryConfig(nextConfig, {
  org: "kibaeon",
  project: "kibaeon",
  silent: true,
  telemetry: false,
  sourcemaps: { disable: true },
});
