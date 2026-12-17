"use client";

import { useState, type ReactNode } from "react";
import { buttonClass, textFieldClass } from "@/components/ui";
import { NICKNAME_MAX, normalizeNickname } from "@/lib/duel/identity";

export function NicknameForm({
  initial = "",
  submitLabel,
  onSubmit,
  children,
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (nickname: string) => void;
  children?: ReactNode;
}) {
  const [value, setValue] = useState(initial);
  const nickname = normalizeNickname(value);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (nickname) onSubmit(nickname);
      }}
    >
      <label className="flex flex-col gap-2">
        <span className="text-sm font-medium">닉네임</span>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={NICKNAME_MAX + 4}
          placeholder={`최대 ${NICKNAME_MAX}자`}
          autoComplete="nickname"
          enterKeyHint="go"
          className={textFieldClass}
        />
      </label>
      <button type="submit" disabled={!nickname} className={buttonClass("primary")}>
        {submitLabel}
      </button>
      {children}
    </form>
  );
}
