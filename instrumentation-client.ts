import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry/options";

// 세션 리플레이는 넣지 않는다(개인정보·용량). 옵션은 lib/sentry/options.ts 한 곳에서 정한다.
Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN));

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
