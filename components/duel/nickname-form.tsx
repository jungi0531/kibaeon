"use client";

import { useState, type ReactNode } from "react";
import { Keycap } from "@/components/paper/keycap";
import { textFieldClass } from "@/components/ui";
import { NICKNAME_MAX, normalizeNickname } from "@/lib/duel/identity";

/** 닉네임 입력칸(라벨 포함). 방 만들기·방 입장 폼이 같은 모양으로 쓴다 */
export function NicknameField({
  value,
  onChange,
  name,
  testId,
  readOnly,
}: {
  value: string;
  onChange?: (value: string) => void;
  /** 폼 제출 시 FormData 로 읽을 이름 */
  name?: string;
  /** 입력칸 data-testid */
  testId?: string;
  readOnly?: boolean;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-sm">닉네임</span>
      <input
        name={name}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        readOnly={readOnly}
        maxLength={NICKNAME_MAX + 4}
        placeholder={`최대 ${NICKNAME_MAX}자`}
        autoComplete="nickname"
        enterKeyHint="go"
        data-testid={testId}
        className={textFieldClass}
      />
    </label>
  );
}

export function NicknameForm({
  initial = "",
  submitLabel,
  onSubmit,
  children,
  beforeSubmit,
  testId,
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (nickname: string) => void;
  children?: ReactNode;
  /** 제출 버튼 위에 넣을 것(예: 로비 공개 체크박스) */
  beforeSubmit?: ReactNode;
  /** 헤드리스 확인용 식별자 접두(있으면 입력칸 `{testId}-input`, 버튼 `{testId}-submit`) */
  testId?: string;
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
      <NicknameField value={value} onChange={setValue} testId={testId ? `${testId}-input` : undefined} />
      {beforeSubmit}
      <Keycap type="submit" variant="primary" size="lg" disabled={!nickname} data-testid={testId ? `${testId}-submit` : undefined} className="w-full">
        {submitLabel}
      </Keycap>
      {children}
    </form>
  );
}
