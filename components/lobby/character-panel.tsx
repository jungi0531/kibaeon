"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { DrawnKeycap } from "@/components/paper/drawn-keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { GoogleIcon } from "@/components/paper/icons";
import { useGuest } from "@/components/duel/use-guest";
import { useAuth } from "@/components/use-auth";
import { useCharacter } from "@/components/use-character";
import { titleClass } from "@/components/ui";
import { withPreview } from "@/lib/auth/preview";
import { signInWithGoogle } from "@/lib/auth/store";
import { setCharacter } from "@/lib/character-store";
import { CHARACTERS, characterById } from "@/lib/characters";
import { lobbyDisplayName, lobbyStatItems } from "@/lib/lobby/profile";
import { playKeySound, prepareSound } from "@/lib/sound";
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
  const name = lobbyDisplayName(signedIn ? auth.nickname : null, guest);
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
        <CharacterStage src={character.src} label={character.label} />

        <div className="flex min-w-0 flex-1 flex-col gap-1.5 lg:w-full lg:items-center">
          <p className={`${titleClass} truncate text-3xl lg:text-4xl`} title={name}>
            {name}
          </p>
          <LoginStatus />
          {/* 모바일: 이름 옆에 작은 기록 */}
          <StatGrid stats={stats} className="mt-1 lg:hidden" />
        </div>
      </div>

      <CharacterPicker selected={characterId} />

      <StatGrid stats={stats} className="hidden lg:grid" />

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <p className="text-muted">
          {signedIn
            ? "연습과 대결 기록이 저장돼요."
            : auth.status === "disabled"
              ? "데모 모드에서는 기록이 저장되지 않아요."
              : "로그인하면 기록이 저장돼요."}
        </p>
        <Link
          href={withPreview("/me", preview)}
          className="inline-flex items-center gap-1.5 rounded-md font-medium underline decoration-2 underline-offset-4 hover:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
        >
          내 기록 보기
        </Link>
      </div>
    </SketchPanel>
  );
}

function LoginStatus() {
  const auth = useAuth();
  if (auth.status === "signedIn") {
    return <p className="text-sm text-muted">구글 로그인{auth.preview ? " (미리보기)" : ""}</p>;
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
      <span>게스트</span>
      {auth.status === "signedOut" && (
        <button
          type="button"
          onClick={() => void signInWithGoogle("/")}
          className="inline-flex items-center gap-1.5 rounded-md font-medium text-fg underline underline-offset-4 hover:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
        >
          <GoogleIcon className="h-4 w-4" />
          구글로 로그인
        </button>
      )}
    </p>
  );
}

/** 큰 캐릭터 + (데스크톱) 떠다니는 키캡 소품. 둥실거림은 모바일에서도, 패럴랙스는 마우스에서만 */
function CharacterStage({ src, label }: { src: string; label: string }) {
  const area = useRef<HTMLDivElement>(null);
  useParallax(area);

  return (
    <div ref={area} className="relative h-24 w-24 shrink-0 lg:h-64 lg:w-64">
      <div aria-hidden data-depth="-8" className="parallax-layer absolute inset-0 hidden lg:block">
        <DrawnKeycap label="ㄱ" className="absolute top-2 left-0 h-10 w-10 text-2xl motion-safe:animate-drift" />
        <DrawnKeycap label="Esc" mono className="absolute top-10 right-0 h-9 w-12 text-xs motion-safe:animate-drift-slow" />
        <DrawnKeycap label="ㅋ" tone="accent" className="absolute right-3 bottom-10 h-9 w-9 text-xl motion-safe:animate-drift" />
      </div>
      {/* 발밑 연필 선 */}
      <svg aria-hidden viewBox="0 0 100 10" className="absolute bottom-0 left-1/2 h-2 w-3/5 -translate-x-1/2 text-muted lg:bottom-2">
        <path d="M3 6c14-3 30-3 47-2 16 0 31 1 46 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M14 8.4c11-1 25-1.2 38-.8 10 .2 21 .4 32-.2" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity=".6" />
      </svg>
      <div data-depth="10" className="parallax-layer absolute inset-0">
        <div className="relative h-full w-full motion-safe:animate-bob">
          <Image src={src} alt={`내 캐릭터 ${label}`} fill priority sizes="(min-width: 1024px) 256px, 96px" className="object-contain" />
        </div>
      </div>
    </div>
  );
}

/** 키캡 셋 중 하나를 누른 채로 두는 선택기 */
function CharacterPicker({ selected }: { selected: string }) {
  return (
    <div role="radiogroup" aria-label="캐릭터 고르기" className="flex items-center gap-2 lg:justify-center">
      <span className="mr-1 text-sm text-muted lg:hidden">캐릭터</span>
      {CHARACTERS.map((c) => {
        const on = c.id === selected;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={c.label}
            title={c.label}
            data-pressed={on}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              prepareSound();
              playKeySound();
            }}
            onClick={() => setCharacter(c.id)}
            className={`keycap h-11 min-w-11 gap-1 px-1.5 lg:h-14 lg:min-w-14 ${on ? "keycap-primary" : ""}`}
          >
            <Image src={c.src} alt="" width={32} height={32} sizes="40px" className="h-8 w-8 object-contain lg:h-10 lg:w-10" />
            <span aria-hidden className="keycap-legend">
              {c.letter}
            </span>
          </button>
        );
      })}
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
            {s.unit && <span className="ml-0.5 text-xs font-normal text-muted">{s.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
