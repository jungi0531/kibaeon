"use client";

import { useId, useState } from "react";
import { Keycap } from "@/components/paper/keycap";
import { textFieldClass } from "@/components/ui";
import { PROFILE_NICKNAME_MAX, PROFILE_NICKNAME_MIN, randomNickname, validateProfileNickname } from "@/lib/auth/profile-nickname";
import { updateNickname } from "@/lib/auth/store";

const RULE = `${PROFILE_NICKNAME_MIN}~${PROFILE_NICKNAME_MAX}자, 한글·영문·숫자·밑줄(_), 띄어쓰기 없이`;

/** 로그인 사용자 닉네임 정하기·바꾸기(새 규칙). 게스트 닉네임은 components/duel/nickname-form.tsx */
export function ProfileNicknameForm({
  initial,
  submitLabel,
  reroll = false,
  onSaved,
}: {
  initial: string;
  submitLabel: string;
  /** "다른 이름" 버튼(예시 닉네임 다시 뽑기) */
  reroll?: boolean;
  onSaved?: (nickname: string) => void;
}) {
  const id = useId();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const check = validateProfileNickname(value);
  const message = error || (value.trim() && !check.ok ? check.error : "");

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (saving) return;
        if (!check.ok) {
          setError(check.error);
          return;
        }
        setSaving(true);
        void updateNickname(value).then((result) => {
          setSaving(false);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setValue(result.nickname);
          setSaved(true);
          onSaved?.(result.nickname);
        });
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        닉네임
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError("");
          setSaved(false);
        }}
        maxLength={PROFILE_NICKNAME_MAX + 4}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        aria-invalid={message ? true : undefined}
        aria-describedby={`${id}-hint`}
        className={textFieldClass}
      />
      <p id={`${id}-hint`} role="status" className={`min-h-5 text-sm ${message ? "text-danger" : "text-muted"}`}>
        {message || (saved ? "저장했어요." : RULE)}
      </p>
      <div className={reroll ? "grid grid-cols-1 gap-2 sm:grid-cols-[auto_minmax(0,1fr)]" : "flex flex-col"}>
        {reroll && (
          <Keycap
            size="lg"
            onClick={() => {
              setValue(randomNickname());
              setError("");
              setSaved(false);
            }}
          >
            다른 이름
          </Keycap>
        )}
        <Keycap type="submit" variant="primary" size="lg" legend="Enter" disabled={!check.ok || saving} className="w-full">
          {saving ? "저장하는 중…" : submitLabel}
        </Keycap>
      </div>
    </form>
  );
}
