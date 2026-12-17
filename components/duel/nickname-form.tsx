"use client";

import { useState, type ReactNode } from "react";
import { Keycap } from "@/components/paper/keycap";
import { textFieldClass } from "@/components/ui";
import { NICKNAME_MAX, normalizeNickname } from "@/lib/duel/identity";

export function NicknameForm({
  initial = "",
  submitLabel,
  onSubmit,
  children,
  beforeSubmit,
  submitLegend = "Enter",
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (nickname: string) => void;
  children?: ReactNode;
  /** 제출 버튼 위에 넣을 것(예: 로비 공개 체크박스) */
  beforeSubmit?: ReactNode;
  submitLegend?: string;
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
      {beforeSubmit}
      <Keycap type="submit" variant="primary" size="lg" legend={submitLegend} disabled={!nickname} className="w-full">
        {submitLabel}
      </Keycap>
      {children}
    </form>
  );
}
