"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { ProfileNicknameForm } from "@/components/profile-nickname-form";
import { titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { useCharacter } from "@/components/use-character";
import { randomNickname } from "@/lib/auth/profile-nickname";
import { saveProfileCharacter } from "@/lib/auth/store";
import { getCharacter } from "@/lib/character-store";
import { characterById } from "@/lib/characters";

const shell = "mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-6 pb-10 lg:max-w-2xl lg:justify-center lg:px-8 lg:pb-24";

/** 구글 로그인 뒤 닉네임 정하기. 구글 실명 대신 이 닉네임만 다른 사람에게 보인다 */
export function WelcomeClient({ next }: { next: string }) {
  const auth = useAuth();
  const router = useRouter();
  const character = characterById(useCharacter());

  if (auth.status === "loading") {
    return (
      <main className={shell}>
        <p className="text-muted">불러오는 중…</p>
      </main>
    );
  }

  if (auth.status !== "signedIn") {
    return (
      <main className={shell}>
        <SketchPanel className="flex flex-col gap-3 p-5 lg:p-8">
          <h1 className={`${titleClass} text-3xl lg:text-4xl`}>로그인하면 여기서 닉네임을 정해요</h1>
          <p className="text-sm text-muted lg:text-base">게스트 닉네임은 마이룸에서 바꿀 수 있어요.</p>
          <div className="flex gap-4 text-sm">
            <Link href="/" className="underline underline-offset-4">
              로비로
            </Link>
            <Link href="/me" className="underline underline-offset-4">
              마이룸
            </Link>
          </div>
        </SketchPanel>
      </main>
    );
  }

  return (
    <main className={shell}>
      <SketchPanel className="flex flex-col gap-5 p-5 lg:gap-6 lg:p-10">
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 lg:h-28 lg:w-28">
            <Image src={character.src} alt="" fill priority sizes="112px" className="object-contain motion-safe:animate-bob" />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className={`${titleClass} text-4xl lg:text-5xl`}>닉네임을 정해요</h1>
            <p className="text-sm text-muted lg:text-base">다른 사람에게는 이 닉네임만 보여요.</p>
          </div>
        </div>
        <SetupForm
          initial={auth.nickname}
          onSaved={() => {
            void saveProfileCharacter(getCharacter());
            router.replace(next);
          }}
        />
      </SketchPanel>
    </main>
  );
}

/** 처음 정할 땐 키보드 낱말 예시를 미리 채운다(클라이언트에서만 그려져 서버와 어긋나지 않는다) */
function SetupForm({ initial, onSaved }: { initial: string | null; onSaved: () => void }) {
  const [example] = useState(() => initial ?? randomNickname());
  return <ProfileNicknameForm initial={example} submitLabel="이 이름으로 시작" reroll onSaved={onSaved} />;
}
