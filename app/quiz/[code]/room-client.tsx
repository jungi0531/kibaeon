"use client";

import { useEffect, type ReactNode } from "react";
import { NicknameForm } from "@/components/duel/nickname-form";
import { DuelHeader } from "@/components/duel/page-header";
import { useGuest } from "@/components/duel/use-guest";
import { KeycapLink } from "@/components/paper/keycap";
import { RoomNotFound } from "@/components/room-not-found";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { QuizPlay } from "@/components/quiz/play";
import { QuizResult } from "@/components/quiz/result";
import { useQuizRoom, type QuizRoom } from "@/components/quiz/use-quiz-room";
import { QuizWaiting } from "@/components/quiz/waiting-room";
import { titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { useDisplayClock } from "@/components/use-display-clock";
import { needsNicknameSetup, signedInProfile } from "@/lib/auth/state";
import { saveNickname } from "@/lib/duel/guest-store";
import { effectiveGuest, type Guest } from "@/lib/duel/identity";
import { DEFAULT_QUIZ_COUNT, DEFAULT_QUIZ_PACK, type QuizPack, type QuizQuestionCount } from "@/lib/quiz/config";
import type { QuizRoomPhase } from "@/lib/quiz/room";

const shell = "mx-auto flex flex-1 w-full max-w-md flex-col gap-4 px-4 pt-3 pb-8 lg:max-w-6xl lg:gap-8 lg:px-8 lg:pt-12";
const playShell = "mx-auto flex flex-1 w-full max-w-md flex-col gap-2 px-3 pt-2 pb-4 lg:max-w-5xl lg:gap-3 lg:px-8 lg:pt-4 lg:pb-6";

export function QuizRoomClient({
  code,
  initialCount = DEFAULT_QUIZ_COUNT,
  initialPack = DEFAULT_QUIZ_PACK,
}: {
  code: string;
  initialCount?: QuizQuestionCount;
  initialPack?: QuizPack;
}) {
  const storedGuest = useGuest();
  const auth = useAuth();
  const profile = signedInProfile(auth);
  const title = "단어 퀴즈전 " + code;

  useEffect(() => {
    if (profile && storedGuest === null) saveNickname(profile.nickname);
  }, [profile, storedGuest]);

  const guest = storedGuest === undefined ? undefined : effectiveGuest(storedGuest, profile);
  const waiting =
    guest === undefined || auth.status === "loading" || needsNicknameSetup(auth) || (profile !== null && guest === null);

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
            <h2 className={titleClass + " text-3xl lg:text-4xl"}>단어 퀴즈전에 초대받았어요</h2>
            <p className="text-sm text-muted">닉네임만 정하면 바로 들어갈 수 있어요. 회원가입은 필요 없어요.</p>
          </div>
          <NicknameForm submitLabel="입장하기" testId="quiz-join" onSubmit={(nickname) => saveNickname(nickname)} />
        </SketchPanel>
      </main>
    );
  }

  return <QuizSession code={code} guest={guest} title={title} initialCount={initialCount} initialPack={initialPack} />;
}

function QuizSession({
  code,
  guest,
  title,
  initialCount,
  initialPack,
}: {
  code: string;
  guest: Guest;
  title: string;
  initialCount: QuizQuestionCount;
  initialPack: QuizPack;
}) {
  const room = useQuizRoom(code, guest, initialCount, initialPack);
  const { status, phase, connection } = room;
  const active = phase === "playing";
  const now = useDisplayClock(active, (t) => String(Math.floor(t / 100)));

  const frame = (children: ReactNode) => (
    <main className={active ? playShell : shell}>
      <DuelHeader title={title} backHref="/" />
      {children}
    </main>
  );

  if (status === "not-found") {
    return frame(<RoomNotFound createHref="/quiz" createLabel="새 퀴즈 방 만들기" />);
  }

  if (status === "full") {
    return frame(
      <SketchPanel className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className={titleClass + " text-3xl lg:text-4xl"}>방이 가득 찼어요</h2>
        <p className="text-muted">이 방에는 이미 네 명이 함께하고 있어요.</p>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <KeycapLink href="/quiz" variant="primary" size="lg">
            새 퀴즈 방 만들기
          </KeycapLink>
          <KeycapLink href="/" size="lg">
            로비로
          </KeycapLink>
        </div>
      </SketchPanel>,
    );
  }

  return frame(
    <>
      {connection === "reconnecting" && (
        <p role="status" className="rounded-lg border-2 border-danger px-3 py-1 text-sm text-danger">
          연결이 끊겼어요. 다시 연결하는 중…
        </p>
      )}
      {status === "connecting" ? (
        <p className="text-muted">방에 들어가는 중…</p>
      ) : (
        <Stage code={code} room={room} phase={phase} now={now} />
      )}
    </>,
  );
}

function Stage({ code, room, phase, now }: { code: string; room: QuizRoom; phase: QuizRoomPhase; now: number }) {
  const game = room.state.game;
  if (phase === "waiting" || !game) return <QuizWaiting code={code} room={room} />;
  if (phase === "finished") return <QuizResult room={room} game={game} code={code} />;
  if (phase === "hostLeft") {
    return (
      <SketchPanel data-testid="quiz-host-left" className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className={titleClass + " text-3xl lg:text-4xl"}>방장이 나가서 경기가 끝났어요</h2>
        <p className="text-muted">이번 판은 여기까지예요. 로비에서 다시 만나요.</p>
        <KeycapLink href="/" variant="primary" size="lg">
          로비로
        </KeycapLink>
      </SketchPanel>
    );
  }
  return <QuizPlay room={room} now={now} />;
}
