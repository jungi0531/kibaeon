"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DuelLobby } from "@/components/duel/lobby";
import { NicknameForm } from "@/components/duel/nickname-form";
import { DuelHeader } from "@/components/duel/page-header";
import { DuelPlay } from "@/components/duel/play";
import { DuelResult } from "@/components/duel/result";
import { useDuelRoom } from "@/components/duel/use-duel-room";
import { useGuest } from "@/components/duel/use-guest";
import { useAuth } from "@/components/use-auth";
import { signedInProfile, type AuthState } from "@/lib/auth/state";
import { buttonClass } from "@/components/ui";
import { saveNickname } from "@/lib/duel/guest-store";
import { effectiveGuest, type Guest } from "@/lib/duel/identity";

const shell =
  "mx-auto flex flex-1 w-full max-w-md flex-col gap-4 px-4 pt-3 pb-8 lg:max-w-6xl lg:gap-8 lg:px-8 lg:pt-12";

export function RoomClient({ code }: { code: string }) {
  const storedGuest = useGuest();
  const auth = useAuth();
  const profile = signedInProfile(auth);
  const [editing, setEditing] = useState(false);

  // 로그인했는데 실시간 신원(playerId)이 아직 없으면 프로필 닉네임으로 만든다(닉네임 입력 없이 입장)
  useEffect(() => {
    if (profile && storedGuest === null) saveNickname(profile.nickname);
  }, [profile, storedGuest]);

  const guest = storedGuest === undefined ? undefined : effectiveGuest(storedGuest, profile);
  const waiting = guest === undefined || auth.status === "loading" || (profile !== null && guest === null);

  if (waiting) {
    return (
      <main className={shell}>
        <DuelHeader title={`대결방 ${code}`} backHref="/duel" />
        <p className="text-muted">불러오는 중…</p>
      </main>
    );
  }

  if (guest === null || (editing && !profile)) {
    return (
      <main className={shell}>
        <DuelHeader title={`대결방 ${code}`} backHref="/duel" />
        <section className="flex flex-col gap-5 rounded-xl border border-border p-5 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-bold lg:text-3xl">{guest ? "닉네임 바꾸기" : "대결에 초대받았어요"}</h2>
            <p className="text-sm text-muted">닉네임만 정하면 바로 들어갈 수 있어요. 회원가입은 필요 없어요.</p>
          </div>
          <NicknameForm
            initial={guest?.nickname ?? ""}
            submitLabel="입장하기"
            onSubmit={(nickname) => {
              saveNickname(nickname);
              setEditing(false);
            }}
          />
        </section>
      </main>
    );
  }

  return (
    <main className={shell}>
      <DuelHeader title={`대결방 ${code}`} backHref="/duel" />
      <DuelSession code={code} guest={guest} auth={auth} onEditNickname={() => setEditing(true)} />
    </main>
  );
}

function DuelSession({
  code,
  guest,
  auth,
  onEditNickname,
}: {
  code: string;
  guest: Guest;
  auth: AuthState;
  onEditNickname: () => void;
}) {
  const room = useDuelRoom(code, guest, auth);
  const { state, status, connection } = room;

  if (status === "full") {
    return (
      <section className="flex flex-col gap-4 rounded-xl border border-border p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className="text-2xl font-bold lg:text-3xl">방이 가득 찼어요</h2>
        <p className="text-muted">이 방에서는 이미 두 사람이 대결 중이에요.</p>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <Link href="/duel" className={buttonClass("primary")}>
            새 방 만들기
          </Link>
          <Link href="/" className={buttonClass()}>
            홈으로
          </Link>
        </div>
      </section>
    );
  }

  return (
    <>
      {connection === "reconnecting" && (
        <p role="status" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
          연결이 끊겼어요. 다시 연결하는 중…
        </p>
      )}
      {status === "connecting" ? (
        <p className="text-muted">방에 들어가는 중…</p>
      ) : state.phase === "lobby" ? (
        <DuelLobby code={code} room={room} onEditNickname={auth.status === "signedIn" ? null : onEditNickname} />
      ) : state.phase === "finished" ? (
        <DuelResult room={room} />
      ) : (
        <DuelPlay key={state.round} room={room} />
      )}
    </>
  );
}
