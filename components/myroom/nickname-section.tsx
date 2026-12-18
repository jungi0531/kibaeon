"use client";

import { useState } from "react";
import { NicknameForm } from "@/components/duel/nickname-form";
import { useGuest } from "@/components/duel/use-guest";
import { ProfileNicknameForm } from "@/components/profile-nickname-form";
import { useAuth } from "@/components/use-auth";
import { saveNickname } from "@/lib/duel/guest-store";
import { MyRoomSection } from "./section";

/** 로그인 → 프로필 닉네임(새 규칙), 게스트·데모 → 이 브라우저의 게스트 닉네임(규칙 그대로) */
export function NicknameSection() {
  const auth = useAuth();
  const guest = useGuest();

  if (auth.status === "signedIn") {
    return (
      <MyRoomSection id="myroom-nickname" title="닉네임 바꾸기" description="구글 계정으로 로그인됨 · 다른 사람에게는 닉네임만 보여요.">
        <ProfileNicknameForm key={auth.nickname ?? ""} initial={auth.nickname ?? ""} submitLabel="닉네임 저장" />
      </MyRoomSection>
    );
  }

  return (
    <MyRoomSection id="myroom-nickname" title="닉네임 바꾸기" description="게스트 닉네임은 이 브라우저에만 저장돼요.">
      {auth.status === "loading" || guest === undefined ? (
        <p className="text-sm text-muted">불러오는 중…</p>
      ) : (
        <GuestNickname initial={guest?.nickname ?? ""} />
      )}
    </MyRoomSection>
  );
}

function GuestNickname({ initial }: { initial: string }) {
  const [saved, setSaved] = useState(false);
  return (
    <NicknameForm
      initial={initial}
      submitLabel="닉네임 저장"
      onSubmit={(nickname) => {
        saveNickname(nickname);
        setSaved(true);
      }}
    >
      <p role="status" className="min-h-5 text-sm text-muted">
        {saved ? "저장했어요." : "대결에서 이 닉네임을 써요."}
      </p>
    </NicknameForm>
  );
}
