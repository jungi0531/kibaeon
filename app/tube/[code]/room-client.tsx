"use client";

import { useEffect } from "react";
import { NicknameForm } from "@/components/duel/nickname-form";
import { DuelHeader } from "@/components/duel/page-header";
import { useGuest } from "@/components/duel/use-guest";
import { useTypingMode } from "@/components/duel/use-typing-mode";
import { KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { TubePlay } from "@/components/tube/play";
import { TubeResult } from "@/components/tube/result";
import { useTubeRoom, type TubeRoom } from "@/components/tube/use-tube-room";
import { TubeWaiting } from "@/components/tube/waiting-room";
import { titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { useCharacter } from "@/components/use-character";
import { useDisplayClock } from "@/components/use-display-clock";
import { needsNicknameSetup, signedInProfile } from "@/lib/auth/state";
import { saveNickname } from "@/lib/duel/guest-store";
import { effectiveGuest, type Guest } from "@/lib/duel/identity";
import { hostNowOf, showLate, sinkCountdown, tubePhase, type TubePhase } from "@/lib/tube/room";
import { startCountdownSeconds } from "@/lib/tube/view";

const shell =
  "mx-auto flex flex-1 w-full max-w-md flex-col gap-4 px-4 pt-3 pb-8 typing:max-lg:gap-2 typing:max-lg:pt-2 lg:max-w-6xl lg:gap-8 lg:px-8 lg:pt-12";

const IN_GAME: readonly TubePhase[] = ["countdown", "playing", "watching"];

export function TubeRoomClient({ code }: { code: string }) {
  const storedGuest = useGuest();
  const auth = useAuth();
  const profile = signedInProfile(auth);
  const title = `튜브 대전 ${code}`;

  // 로그인했는데 실시간 신원(playerId)이 아직 없으면 프로필 닉네임으로 만든다
  useEffect(() => {
    if (profile && storedGuest === null) saveNickname(profile.nickname);
  }, [profile, storedGuest]);

  const guest = storedGuest === undefined ? undefined : effectiveGuest(storedGuest, profile);
  const waiting = guest === undefined || auth.status === "loading" || needsNicknameSetup(auth) || (profile !== null && guest === null);

  if (waiting) {
    return (
      <main className={shell}>
        <DuelHeader title={title} backHref="/" />
        <p className="text-muted">불러오는 중…</p>
      </main>
    );
  }

  if (guest === null) {
    return (
      <main className={shell}>
        <DuelHeader title={title} backHref="/" />
        <SketchPanel className="flex flex-col gap-5 p-5 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
          <div className="flex flex-col gap-1">
            <h2 className={`${titleClass} text-3xl lg:text-4xl`}>튜브 대전에 초대받았어요</h2>
            <p className="text-sm text-muted">닉네임만 정하면 바로 들어갈 수 있어요. 회원가입은 필요 없어요.</p>
          </div>
          <NicknameForm submitLabel="입장하기" testId="tube-join" onSubmit={(nickname) => saveNickname(nickname)} />
        </SketchPanel>
      </main>
    );
  }

  return (
    <main className={shell}>
      <DuelHeader title={title} backHref="/" />
      <TubeSession code={code} guest={guest} />
    </main>
  );
}

function TubeSession({ code, guest }: { code: string; guest: Guest }) {
  const character = useCharacter();
  const room = useTubeRoom(code, guest, character);
  const { state, status, connection } = room;
  const game = state.game;

  // 화면 시계: 단계·카운트다운 초·"늦었어요" 표시가 바뀔 때만 다시 그린다
  const clockActive = (game !== null && game.endedAt === null) || state.late !== null;
  const now = useDisplayClock(clockActive, (t) => {
    const hostNow = hostNowOf(state, t);
    const phase = tubePhase(state, hostNow);
    const seconds = game ? `${sinkCountdown(game, hostNow).seconds}:${startCountdownSeconds(game, hostNow)}` : "";
    return `${phase}|${seconds}|${showLate(state, t)}`;
  });
  const phase = tubePhase(state, hostNowOf(state, now));
  const inGame = status === "joined" && IN_GAME.includes(phase);
  // 경기 중: 모바일에서 머리말·방 제목을 접어 입력창을 가상 키보드 위에 둔다
  useTypingMode(inGame);

  if (status === "full") {
    return (
      <SketchPanel className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className={`${titleClass} text-3xl lg:text-4xl`}>방이 가득 찼어요</h2>
        <p className="text-muted">이 방에는 이미 네 명이 함께하고 있어요.</p>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <KeycapLink href="/tube" variant="primary" size="lg">
            새 튜브 방 만들기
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
      {status === "connecting" ? <p className="text-muted">방에 들어가는 중…</p> : <Stage code={code} room={room} phase={phase} now={now} />}
    </>
  );
}

function Stage({ code, room, phase, now }: { code: string; room: TubeRoom; phase: TubePhase; now: number }) {
  const game = room.state.game;
  if (phase === "waiting" || !game) return <TubeWaiting code={code} room={room} />;
  if (phase === "finished") return <TubeResult room={room} game={game} />;
  if (phase === "hostLeft") {
    return (
      <SketchPanel data-testid="tube-host-left" className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className={`${titleClass} text-3xl lg:text-4xl`}>방장이 나가서 대결이 종료됐어요</h2>
        <p className="text-muted">이번 판은 여기까지예요. 로비에서 다시 만나요.</p>
        <KeycapLink href="/" variant="primary" size="lg">
          로비로
        </KeycapLink>
      </SketchPanel>
    );
  }
  return <TubePlay room={room} now={now} />;
}
