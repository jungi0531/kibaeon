"use client";

/**
 * 튜브 방 만들기·코드로 들어가기(/tube). 방 코드 규칙·닉네임 저장은 대결과 같다.
 * 튜브 방은 Realtime 만 쓰므로 DB 기록(rooms)·로비 공개는 하지 않는다.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NicknameForm } from "@/components/duel/nickname-form";
import { useGuest } from "@/components/duel/use-guest";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { textFieldBase } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { withPreview } from "@/lib/auth/preview";
import { welcomeHref } from "@/lib/auth/welcome";
import { saveNickname } from "@/lib/duel/guest-store";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";

function useCreateTubeRoom() {
  const router = useRouter();
  return (nickname: string) => {
    saveNickname(nickname);
    router.push(`/tube/${generateRoomCode()}`);
  };
}

export function TubeCreateForm() {
  const guest = useGuest();
  const auth = useAuth();
  const create = useCreateTubeRoom();

  if (guest === undefined || auth.status === "loading") return <p className="text-sm text-muted">불러오는 중…</p>;

  if (auth.status === "signedIn" && auth.nickname === null) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm">방을 만들기 전에 다른 사람에게 보일 닉네임을 정해요.</p>
        <KeycapLink href={welcomeHref("/tube")} variant="primary" size="lg" className="w-full">
          닉네임 정하기
        </KeycapLink>
      </div>
    );
  }

  if (auth.status === "signedIn" && auth.nickname !== null) {
    const nickname = auth.nickname;
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm">
          <span className="font-semibold">{nickname}</span> 닉네임으로 함께해요.{" "}
          <Link href={withPreview("/me", auth.preview)} className="text-muted underline underline-offset-4 hover:text-fg">
            바꾸기
          </Link>
        </p>
        <Keycap variant="primary" size="lg" data-testid="tube-create" onClick={() => create(nickname)} className="w-full">
          튜브 방 만들기
        </Keycap>
      </div>
    );
  }

  return (
    <NicknameForm
      key={guest?.nickname ?? ""}
      initial={guest?.nickname ?? ""}
      submitLabel="튜브 방 만들기"
      testId="tube-create"
      onSubmit={create}
    />
  );
}

export function TubeCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const normalized = normalizeRoomCode(code);
  const valid = isValidRoomCode(normalized);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push(`/tube/${normalized}`);
      }}
    >
      <label className="flex flex-col gap-2">
        <span className="text-sm">방 코드 {ROOM_CODE_LENGTH}자리</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="예: K7P2QX"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={ROOM_CODE_LENGTH + 2}
          data-testid="tube-code-input"
          className={`${textFieldBase} font-mono tracking-widest uppercase`}
        />
      </label>
      <Keycap type="submit" disabled={!valid} data-testid="tube-code-submit" className="w-full">
        들어가기
      </Keycap>
    </form>
  );
}
