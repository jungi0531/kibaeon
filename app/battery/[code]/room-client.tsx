"use client";

import { useEffect, type ReactNode } from "react";
import { BatteryPlay } from "@/components/battery/play";
import { BatteryResult } from "@/components/battery/result";
import { useBatteryRoom, type BatteryRoom } from "@/components/battery/use-battery-room";
import { BatteryWaiting } from "@/components/battery/waiting-room";
import { NicknameForm } from "@/components/duel/nickname-form";
import { DuelHeader } from "@/components/duel/page-header";
import { useGuest } from "@/components/duel/use-guest";
import { useTypingMode } from "@/components/duel/use-typing-mode";
import { KeycapLink } from "@/components/paper/keycap";
import { RoomNotFound } from "@/components/room-not-found";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { useCharacter } from "@/components/use-character";
import { useDisplayClock } from "@/components/use-display-clock";
import { needsNicknameSetup, signedInProfile } from "@/lib/auth/state";
import { batteryPhase, drainCountdown, hostNowOf, showLate, type BatteryPhase } from "@/lib/battery/room";
import { startCountdownSeconds } from "@/lib/battery/view";
import { DEFAULT_BATTERY_WORD_PACKS, type BatteryWordPackId } from "@/lib/battery/words";
import { saveNickname } from "@/lib/duel/guest-store";
import { effectiveGuest, type Guest } from "@/lib/duel/identity";

const shell = "mx-auto flex flex-1 w-full max-w-md flex-col gap-4 px-4 pt-3 pb-8 lg:max-w-6xl lg:gap-8 lg:px-8 lg:pt-12";
/** 경기 중: 모바일은 머리말을 접고 촘촘히, 데스크톱은 방 제목·위 여백을 줄여 한 화면에 */
const playShell = "mx-auto flex flex-1 w-full max-w-md flex-col gap-2 px-3 pt-2 pb-3 lg:max-w-6xl lg:gap-3 lg:px-8 lg:pt-4 lg:pb-4";

const IN_GAME: readonly BatteryPhase[] = ["countdown", "playing", "watching"];

export function BatteryRoomClient({ code, initialWordPacks = DEFAULT_BATTERY_WORD_PACKS }: { code: string; initialWordPacks?: readonly BatteryWordPackId[] }) {
  const storedGuest = useGuest();
  const auth = useAuth();
  const profile = signedInProfile(auth);
  const title = `배터리 쟁탈전 ${code}`;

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
            <h2 className={`${titleClass} text-3xl lg:text-4xl`}>배터리 쟁탈전에 초대받았어요</h2>
            <p className="text-sm text-muted">닉네임만 정하면 바로 들어갈 수 있어요. 회원가입은 필요 없어요.</p>
          </div>
          <NicknameForm submitLabel="입장하기" testId="battery-join" onSubmit={(nickname) => saveNickname(nickname)} />
        </SketchPanel>
      </main>
    );
  }

  return <BatterySession code={code} guest={guest} title={title} initialWordPacks={initialWordPacks} />;
}

function BatterySession({ code, guest, title, initialWordPacks }: { code: string; guest: Guest; title: string; initialWordPacks: readonly BatteryWordPackId[] }) {
  const character = useCharacter();
  const room = useBatteryRoom(code, guest, character, initialWordPacks);
  const { state, status, connection } = room;
  const game = state.game;

  // 화면 시계: 단계·카운트다운 초·"채갔어요" 표시가 바뀔 때만 다시 그린다
  const clockActive = (game !== null && game.endedAt === null) || state.late !== null;
  const now = useDisplayClock(clockActive, (t) => {
    const hostNow = hostNowOf(state, t);
    const phase = batteryPhase(state, hostNow);
    const seconds = game ? `${drainCountdown(game, hostNow).seconds}:${startCountdownSeconds(game, hostNow)}` : "";
    return `${phase}|${seconds}|${showLate(state, t)}`;
  });
  const phase = batteryPhase(state, hostNowOf(state, now));
  const inGame = status === "joined" && IN_GAME.includes(phase);
  // 경기 중: 모바일에서 사이트 머리말을 접어 입력창을 가상 키보드 위에 둔다
  useTypingMode(inGame);

  const frame = (children: ReactNode) =>
    inGame ? (
      <main className={playShell}>{children}</main>
    ) : (
      <main className={shell}>
        <DuelHeader title={title} backHref="/" />
        {children}
      </main>
    );

  if (status === "not-found") {
    return frame(<RoomNotFound createHref="/battery" createLabel="새 배터리 방 만들기" />);
  }

  if (status === "full") {
    return frame(
      <SketchPanel className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className={`${titleClass} text-3xl lg:text-4xl`}>방이 가득 찼어요</h2>
        <p className="text-muted">이 방에는 이미 네 명이 함께하고 있어요.</p>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <KeycapLink href="/battery" variant="primary" size="lg">
            새 배터리 방 만들기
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
      {status === "connecting" ? <p className="text-muted">방에 들어가는 중…</p> : <Stage code={code} room={room} phase={phase} now={now} />}
    </>,
  );
}

function Stage({ code, room, phase, now }: { code: string; room: BatteryRoom; phase: BatteryPhase; now: number }) {
  const game = room.state.game;
  if (phase === "waiting" || !game) return <BatteryWaiting code={code} room={room} />;
  if (phase === "finished") return <BatteryResult room={room} game={game} />;
  if (phase === "hostLeft") {
    return (
      <SketchPanel data-testid="battery-host-left" className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
        <h2 className={`${titleClass} text-3xl lg:text-4xl`}>방장이 나가서 경기가 끝났어요</h2>
        <p className="text-muted">이번 판은 여기까지예요. 로비에서 다시 만나요.</p>
        <KeycapLink href="/" variant="primary" size="lg">
          로비로
        </KeycapLink>
      </SketchPanel>
    );
  }
  return <BatteryPlay room={room} now={now} />;
}
