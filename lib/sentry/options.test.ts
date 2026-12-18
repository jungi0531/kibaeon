import { describe, expect, it } from "vitest";
import { SENTRY_TRACES_SAMPLE_RATE, sentryOptions } from "./options";

describe("sentryOptions", () => {
  it("DSN 이 없으면 꺼진다", () => {
    expect(sentryOptions(undefined).enabled).toBe(false);
    expect(sentryOptions("").enabled).toBe(false);
    expect(sentryOptions("   ").enabled).toBe(false);
  });

  it("DSN 이 있으면 켜지고 앞뒤 공백은 지운다", () => {
    const options = sentryOptions("  https://abc@example.ingest.sentry.io/1  ");
    expect(options.enabled).toBe(true);
    expect(options.dsn).toBe("https://abc@example.ingest.sentry.io/1");
  });

  it("개인정보는 기본으로 보내지 않는다", () => {
    expect(sentryOptions("https://abc@example.ingest.sentry.io/1").sendDefaultPii).toBe(false);
    expect(sentryOptions(undefined).sendDefaultPii).toBe(false);
  });

  it("성능 추적 비율은 낮게(0.1)", () => {
    expect(SENTRY_TRACES_SAMPLE_RATE).toBe(0.1);
    expect(sentryOptions("https://abc@example.ingest.sentry.io/1").tracesSampleRate).toBe(0.1);
  });

  it("세션 리플레이는 쓰지 않는다(비율 0)", () => {
    const options = sentryOptions("https://abc@example.ingest.sentry.io/1");
    expect(options.replaysSessionSampleRate).toBe(0);
    expect(options.replaysOnErrorSampleRate).toBe(0);
  });
});
