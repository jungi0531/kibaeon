"use client";

import { useId, useState } from "react";
import { DuelHeader } from "@/components/duel/page-header";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { textFieldClass, titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { readSentAt, sendFeedback, writeSentAt } from "@/lib/feedback/api";
import {
  CONTACT_MAX,
  MESSAGE_MAX,
  buildFeedbackRow,
  charCount,
  cooldownMessage,
  cooldownRemaining,
  feedbackUserId,
  pageFromReferrer,
  trimUserAgent,
  validateFeedback,
} from "@/lib/feedback/feedback";
import { isDemoMode } from "@/lib/supabase/config";

const shell = "mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-6 pb-10 lg:max-w-2xl lg:gap-6 lg:px-8 lg:pt-10";

/** 피드백 보내기. 게스트도 보낼 수 있고, 로그인했으면 계정과 함께 남는다 */
export function FeedbackClient({ from }: { from: string | null }) {
  const [sent, setSent] = useState(false);

  return (
    <main className={shell}>
      <DuelHeader title="피드백" demoNote={false} />
      {sent ? (
        <SketchPanel className="flex flex-col items-start gap-4 p-5 lg:p-8" aria-live="polite">
          <p className={`${titleClass} text-3xl lg:text-4xl`}>고마워요! 잘 읽어 볼게요.</p>
          <p className="text-sm text-muted lg:text-base">연락처를 남겼다면 필요할 때 답을 드릴게요.</p>
          <KeycapLink href="/" variant="primary" size="lg">
            로비로
          </KeycapLink>
        </SketchPanel>
      ) : (
        <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
          <p className="text-sm text-muted lg:text-base">불편했던 점, 바라는 점, 찾은 버그를 편하게 적어 주세요.</p>
          {isDemoMode() ? (
            <p className="rounded-md border-2 border-dashed border-border px-3 py-2 text-sm text-muted">
              데모 모드라서 지금은 피드백을 보낼 수 없어요.
            </p>
          ) : (
            <FeedbackForm from={from} onSent={() => setSent(true)} />
          )}
        </SketchPanel>
      )}
    </main>
  );
}

function FeedbackForm({ from, onSent }: { from: string | null; onSent: () => void }) {
  const id = useId();
  const auth = useAuth();
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const count = charCount(message);

  const submit = async () => {
    const check = validateFeedback({ message, contact });
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const remaining = cooldownRemaining(readSentAt(), Date.now());
    if (remaining > 0) {
      setError(cooldownMessage(remaining));
      return;
    }
    setSending(true);
    const row = buildFeedbackRow(check.value, {
      page: from ?? pageFromReferrer(document.referrer, window.location.origin),
      userAgent: trimUserAgent(navigator.userAgent),
      userId: feedbackUserId(auth),
    });
    const result = await sendFeedback(row);
    setSending(false);
    if (result === "sent") {
      writeSentAt(Date.now());
      onSent();
      return;
    }
    setError(result === "unavailable" ? "지금은 피드백을 보낼 수 없어요." : "보내지 못했어요. 잠시 뒤에 다시 해 주세요.");
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!sending) void submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={`${id}-message`} className="text-sm font-medium">
            내용
          </label>
          <span id={`${id}-count`} className={`font-mono text-xs ${count > MESSAGE_MAX ? "text-danger" : "text-muted"}`}>
            {count}/{MESSAGE_MAX}
          </span>
        </div>
        <textarea
          id={`${id}-message`}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setError("");
          }}
          maxLength={MESSAGE_MAX}
          rows={6}
          required
          aria-describedby={`${id}-count`}
          className={`${textFieldClass} min-h-36 resize-y text-base lg:min-h-48 lg:text-lg`}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-contact`} className="text-sm font-medium">
          연락처 <span className="font-normal text-muted">(선택 · 답을 받고 싶다면 이메일 등)</span>
        </label>
        <input
          id={`${id}-contact`}
          value={contact}
          onChange={(e) => {
            setContact(e.target.value);
            setError("");
          }}
          maxLength={CONTACT_MAX}
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          className={`${textFieldClass} text-base lg:text-lg`}
        />
      </div>

      <p role="status" className="min-h-5 text-sm text-danger">
        {error}
      </p>

      <Keycap type="submit" variant="primary" size="lg" disabled={sending || message.trim() === ""} className="w-full">
        {sending ? "보내는 중…" : "보내기"}
      </Keycap>
    </form>
  );
}
