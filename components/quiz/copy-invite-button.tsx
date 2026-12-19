"use client";

import { useState, type ReactNode } from "react";
import { LinkIcon } from "@/components/paper/icons";
import { Keycap } from "@/components/paper/keycap";
import type { QuizPack, QuizQuestionCount } from "@/lib/quiz/config";
import { quizInviteUrl } from "@/lib/quiz/view";

/** 퀴즈 초대 링크 복사 키캡(대기실·혼자 판 결과 공용) */
export function CopyInviteButton({
  code,
  count,
  pack,
  children,
  size = "lg",
  testId = "quiz-copy-link",
}: {
  code: string;
  count: QuizQuestionCount;
  pack?: QuizPack;
  children: ReactNode;
  size?: "md" | "lg";
  testId?: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const url = quizInviteUrl(code, typeof window !== "undefined" ? window.location.origin : "", count, pack);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // 클립보드 미지원 환경 무시
    }
  };

  return (
    <Keycap size={size} onClick={copy} data-testid={testId} className="w-full gap-2">
      <LinkIcon className="h-4 w-4" />
      {copied ? "초대 링크를 복사했어요!" : children}
    </Keycap>
  );
}
