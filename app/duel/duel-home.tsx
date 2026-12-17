"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DuelHeader } from "@/components/duel/page-header";
import { NicknameForm } from "@/components/duel/nickname-form";
import { useGuest } from "@/components/duel/use-guest";
import { useAuth } from "@/components/use-auth";
import { withPreview } from "@/lib/auth/preview";
import Link from "next/link";
import { buttonClass, textFieldClass } from "@/components/ui";
import { saveNickname } from "@/lib/duel/guest-store";
import { recordRoom } from "@/lib/duel/records";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";

export function DuelHome() {
  const router = useRouter();
  const guest = useGuest();
  const auth = useAuth();
  const [code, setCode] = useState("");
  const normalized = normalizeRoomCode(code);

  const createRoom = (nickname: string) => {
    saveNickname(nickname);
    const room = generateRoomCode();
    void recordRoom(room);
    router.push(`/duel/${room}`);
  };

  return (
    <main className="mx-auto flex flex-1 w-full max-w-md flex-col gap-6 px-4 pt-3 pb-8 lg:max-w-5xl lg:gap-10 lg:px-8 lg:pt-16">
      <DuelHeader title="친구와 대결" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <section className="flex flex-col gap-4 rounded-xl border border-border p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold lg:text-2xl">방 만들기</h2>
            <p className="text-sm text-muted">방을 만들고 초대 링크를 친구에게 보내요. 회원가입은 필요 없어요.</p>
          </div>
          {guest === undefined || auth.status === "loading" ? (
            <p className="text-sm text-muted">불러오는 중…</p>
          ) : auth.status === "signedIn" ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm">
                <span className="font-semibold">{auth.nickname}</span> 닉네임으로 대결해요.{" "}
                <Link href={withPreview("/me", auth.preview)} className="text-muted underline underline-offset-4 hover:text-fg">
                  바꾸기
                </Link>
              </p>
              <button type="button" onClick={() => createRoom(auth.nickname)} className={buttonClass("primary")}>
                방 만들기
              </button>
            </div>
          ) : (
            <NicknameForm key={guest?.nickname ?? ""} initial={guest?.nickname ?? ""} submitLabel="방 만들기" onSubmit={createRoom} />
          )}
        </section>

        <section className="flex flex-col gap-4 rounded-xl border border-border p-5 lg:p-8">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold lg:text-2xl">코드로 들어가기</h2>
            <p className="text-sm text-muted">친구에게 받은 {ROOM_CODE_LENGTH}자리 코드를 넣어요.</p>
          </div>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (isValidRoomCode(normalized)) router.push(`/duel/${normalized}`);
            }}
          >
            <label className="flex flex-col gap-2">
              <span className="text-sm font-medium">방 코드</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="예: K7P2QX"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={ROOM_CODE_LENGTH + 2}
                className={`${textFieldClass} font-mono tracking-widest uppercase`}
              />
            </label>
            <button type="submit" disabled={!isValidRoomCode(normalized)} className={buttonClass()}>
              들어가기
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
