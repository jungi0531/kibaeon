"use client";

import { useEffect, useState } from "react";
import { DuelBetween } from "@/components/duel/between";
import { DuelLobby } from "@/components/duel/lobby";
import { NicknameForm } from "@/components/duel/nickname-form";
import { DuelHeader } from "@/components/duel/page-header";
import { DuelPlay } from "@/components/duel/play";
import { DuelResult } from "@/components/duel/result";
import { useDuelRoom } from "@/components/duel/use-duel-room";
import { useGuest } from "@/components/duel/use-guest";
import { useAuth } from "@/components/use-auth";
import { needsNicknameSetup, signedInProfile, type AuthState } from "@/lib/auth/state";
import { KeycapLink } from "@/components/paper/keycap";
import { RoomNotFound } from "@/components/room-not-found";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { useLobbyAdvert } from "@/components/duel/use-lobby-advert";
import { useTypingMode } from "@/components/duel/use-typing-mode";
import { useCharacter } from "@/components/use-character";
import { titleClass } from "@/components/ui";
import { saveNickname } from "@/lib/duel/guest-store";
import { effectiveGuest, type Guest } from "@/lib/duel/identity";
import { isTypingScreen } from "@/lib/duel/view";

const shell =
  "mx-auto flex flex-1 w-full max-w-md flex-col gap-4 px-4 pt-3 pb-8 typing:max-lg:gap-2 typing:max-lg:pt-2 lg:max-w-6xl lg:gap-8 lg:px-8 lg:pt-12";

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
  // 로그인했는데 닉네임이 없으면 NicknameGuard 가 /welcome 으로 보낸다(그동안 기다림)
  const waiting =
    guest === undefined || auth.status === "loading" || needsNicknameSetup(auth) || (profile !== null && guest === null);

  if (waiting) {
    return (
      <main className={shell}>
        <DuelHeader title={`대결방 ${code}`} backHref="/" />
        <p className="text-muted">불러오는 중…</p>
      </main>
    );
  }

  if (guest === null || (editing && !profile)) {
    return (
      <main className={shell}>
        <DuelHeader title={`대결방 ${code}`} backHref="/" />
        <SketchPanel className="flex flex-col gap-5 p-5 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-3xl lg:text-4xl`}>{guest ? "닉네임 바꾸기" : "대결에 초대받았어요"}</h2>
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
        </SketchPanel>
      </main>
    );
  }

  return (
    <main className={shell}>
      <DuelHeader title={`대결방 ${code}`} backHref="/" />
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
  const character = useCharacter();
  const room = useDuelRoom(code, guest, auth, character);
  const { state, status, connection } = room;
  // 내가 만든 공개 방이면 로비 목록에 알린다(아니면 아무것도 안 함). 없는 방이면 절대 알리지 않는다
  useLobbyAdvert({ code, hostNickname: guest.nickname, character, state, enabled: status !== "not-found" });
  // 카운트다운·경기 중: 모바일에서 머리말을 접는다
  useTypingMode(status === "joined" && isTypingScreen(state.phase));

  if (status === "not-found") {
    return <RoomNotFound createHref="/duel" createLabel="새 방 만들기" />;
  }

  if (status === "full") {
    return (
      <SketchPanel className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className={`${titleClass} text-3xl lg:text-4xl`}>방이 가득 찼어요</h2>
        <p className="text-muted">이 방에서는 이미 두 사람이 대결 중이에요.</p>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <KeycapLink href="/duel" variant="primary" size="lg">
            새 방 만들기
          </KeycapLink>
          <KeycapLink href="/" size="lg">
            로비로
          </KeycapLink>
        </div>
      </SketchPanel>
    );
  }

  return (
    <>
      {connection === "reconnecting" && (
        <p role="status" className="rounded-lg border-2 border-danger px-3 py-2 text-sm text-danger">
          연결이 끊겼어요. 다시 연결하는 중…
        </p>
      )}
      {status === "connecting" ? (
        <p className="text-muted">방에 들어가는 중…</p>
      ) : state.phase === "lobby" ? (
        <DuelLobby code={code} room={room} character={character} onEditNickname={auth.status === "signedIn" ? null : onEditNickname} />
      ) : state.phase === "finished" ? (
        <DuelResult room={room} />
      ) : state.phase === "between" ? (
        <DuelBetween room={room} />
      ) : (
        <DuelPlay key={state.round} room={room} />
      )}
    </>
  );
}
