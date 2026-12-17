"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** 루트 레이아웃까지 깨졌을 때의 화면. 오류는 Sentry 로 보낸다(DSN 이 없으면 아무것도 안 함) */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "center",
          gap: 16,
          padding: "24px",
          background: "#f7f1e6",
          color: "#3f3428",
          fontFamily: '"Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif',
        }}
      >
        <h1 style={{ margin: 0, fontSize: 28 }}>문제가 생겼어요</h1>
        <p style={{ margin: 0 }}>잠시 뒤 다시 시도해 주세요.</p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            padding: "10px 18px",
            borderRadius: 8,
            border: "2px solid #8f7656",
            background: "#efe4cf",
            color: "#3f3428",
            fontSize: 16,
            cursor: "pointer",
          }}
        >
          다시 시도
        </button>
      </body>
    </html>
  );
}
