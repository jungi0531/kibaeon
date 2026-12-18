"use client";
import { LivingCharacter } from "@/components/character/living-character";

import { useRef } from "react";
import { DrawnKeycap } from "@/components/paper/drawn-keycap";
import { KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { useGuest } from "@/components/duel/use-guest";
import { useAuth } from "@/components/use-auth";
import { useCharacter } from "@/components/use-character";
import { titleClass } from "@/components/ui";
import { withPreview } from "@/lib/auth/preview";
import { playKeySound, prepareSound } from "@/lib/sound";
import { characterById, type CharacterId } from "@/lib/characters";
import { lobbyDisplayName, lobbyStatItems } from "@/lib/lobby/profile";
import { useMyRecords } from "./use-my-records";
import { useParallax } from "./use-parallax";

/** 로비 왼쪽 "내 캐릭터": 모바일은 위쪽 가로 카드, 데스크톱은 세로 패널 */
export function CharacterPanel() {
  const auth = useAuth();
  const guest = useGuest();
  const records = useMyRecords(auth);
  const characterId = useCharacter();
  const character = characterById(characterId);
  const signedIn = auth.status === "signedIn";
  const preview = signedIn && auth.preview;
  const name = lobbyDisplayName(signedIn ? auth : null, guest);
  const stats = lobbyStatItems(signedIn ? records : null);

  return (
    <SketchPanel aria-labelledby="my-character" className="flex flex-col gap-4 p-4 lg:gap-5 lg:p-6">
      <h2 id="my-character" className="sr-only">
        내 캐릭터
      </h2>
      <p aria-hidden className="hidden font-hand text-xl font-bold text-muted lg:block">
        내 캐릭터
      </p>

      <div className="flex items-center gap-4 lg:flex-col lg:gap-3">
        <CharacterStage characterId={characterId} label={character.label} />

        <div className="flex min-w-0 flex-1 flex-col gap-1.5 lg:w-full lg:items-center">
          <p className={`${titleClass} truncate text-3xl lg:text-4xl`} title={name}>
            {name}
          </p>
          <LoginStatus />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <KeycapLink href={withPreview("/me", preview)} size="sm">
              내 정보
            </KeycapLink>
            <KeycapLink href="/practice" size="sm" data-testid="lobby-practice">
              혼자 연습
            </KeycapLink>
          </div>
          {/* 모바일: 이름 옆에 작은 기록 */}
          <StatGrid stats={stats} className="mt-1 lg:hidden" />
        </div>
      </div>

      <StatGrid stats={stats} className="hidden lg:grid" />

    </SketchPanel>
  );
}

/** 로그인 상태 표시: 미리보기(개발용 가짜 로그인)일 때만. 게스트·데모에는 아무것도 안 보인다 */
function LoginStatus() {
  const auth = useAuth();
  return auth.status === "signedIn" && auth.preview ? <p className="text-sm text-muted">미리보기</p> : null;
}

/** 캐릭터를 누를 때마다 키 소리(설정의 켜짐/꺼짐·음량을 따른다. 꺼져 있으면 playKeySound 가 아무것도 안 한다) */
const tapSound = () => {
  prepareSound();
  playKeySound();
};

/** 큰 캐릭터 + (데스크톱) 떠다니는 키캡 소품. 둥실거림은 모바일에서도, 패럴랙스는 마우스에서만 */
function CharacterStage({ characterId, label }: { characterId: CharacterId; label: string }) {
  const area = useRef<HTMLDivElement>(null);
  useParallax(area);

  return (
    <div ref={area} className="relative h-24 w-24 shrink-0 lg:h-64 lg:w-64">
      <div aria-hidden data-depth="-8" className="parallax-layer absolute inset-0 hidden lg:block">
        <DrawnKeycap label="ㄱ" className="absolute top-2 left-0 h-10 w-10 text-2xl motion-safe:animate-drift" />
        <DrawnKeycap label="Esc" mono className="absolute top-10 right-0 h-9 w-12 text-plain-xs motion-safe:animate-drift-slow" />
        <DrawnKeycap label="ㅋ" tone="accent" className="absolute right-3 bottom-10 h-9 w-9 text-xl motion-safe:animate-drift" />
      </div>
      {/* 발밑 연필 선 */}
      <svg aria-hidden viewBox="0 0 100 10" className="absolute bottom-0 left-1/2 h-2 w-3/5 -translate-x-1/2 text-muted lg:bottom-2">
        <path d="M3 6c14-3 30-3 47-2 16 0 31 1 46 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M14 8.4c11-1 25-1.2 38-.8 10 .2 21 .4 32-.2" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity=".6" />
      </svg>
      <div data-depth="10" className="parallax-layer absolute inset-0">
        <LivingCharacter
          id={characterId}
          alt={`내 캐릭터 ${label}`}
          tapLabel={`내 캐릭터 ${label} 누르기`}
          onTap={tapSound}
          priority
          sizes="(min-width: 1024px) 256px, 96px"
        />
      </div>
    </div>
  );
}

function StatGrid({ stats, className = "" }: { stats: ReturnType<typeof lobbyStatItems>; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 gap-x-3 gap-y-1 lg:gap-2 ${className}`}>
      {stats.map((s) => (
        <div key={s.label} className="flex min-w-0 items-baseline gap-1.5 lg:flex-col lg:gap-0 lg:rounded-lg lg:border-2 lg:border-border lg:bg-bg lg:px-3 lg:py-2">
          <dt className="shrink-0 text-xs text-muted">{s.label}</dt>
          <dd className="truncate text-sm font-semibold tabular-nums lg:text-xl">
            {s.value}
            {s.unit && <span className="ml-0.5 text-xs text-muted">{s.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
