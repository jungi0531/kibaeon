"use client";

import Image from "next/image";
import { useRef, type KeyboardEvent } from "react";
import { LivingCharacter } from "@/components/character/living-character";
import { useGuest } from "@/components/duel/use-guest";
import { SketchRule } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { useCharacter } from "@/components/use-character";
import type { AuthState } from "@/lib/auth/state";
import { saveProfileCharacter } from "@/lib/auth/store";
import { setCharacter } from "@/lib/character-store";
import { CHARACTERS, characterById, type CharacterId } from "@/lib/characters";
import { radioKeyIndex } from "@/lib/ui/radio-group";
import { NicknameEditor, nicknameHint } from "./nickname-section";
import { CustomizeBlock, MyRoomSection } from "./section";

/** 고르기: 이 브라우저(localStorage) + 로그인했으면 프로필에도(실패는 조용히 무시) */
const choose = (id: CharacterId) => {
  setCharacter(id);
  void saveProfileCharacter(id);
};

/** 무대 이름표에 쓸 닉네임: 로그인 → 프로필, 그 밖 → 게스트. undefined = 아직 모름, null = 없음 */
const shownNickname = (auth: AuthState, guestNickname: string | null | undefined): string | null | undefined => {
  if (auth.status === "signedIn") return auth.nickname;
  if (auth.status === "loading") return undefined;
  return guestNickname;
};

/**
 * 꾸미기 탭의 내 캐릭터 칸: 가운데 무대(크게 보이는 캐릭터 + 닉네임 이름표) 아래에 고르기 묶음.
 * 모바일은 위아래로, 데스크톱은 묶음 두 개(캐릭터 고르기·닉네임 바꾸기)를 나란히 둔다.
 * 모자·안경·키캡 스킨이 생기면 CustomizeBlock 을 더하고 무대(CharacterStage)에 겹쳐 그린다.
 */
export function CharacterSection() {
  const auth = useAuth();
  const guest = useGuest();
  const selected = useCharacter();
  const nickname = shownNickname(auth, guest === undefined ? undefined : (guest?.nickname ?? null));

  return (
    <MyRoomSection
      id="myroom-character"
      title="내 캐릭터"
      description={auth.status === "signedIn" ? "로그인한 곳 어디서나 같은 캐릭터가 나와요." : "이 브라우저에 저장돼요."}
    >
      <CharacterStage selected={selected} nickname={nickname} />
      <SketchRule />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-10">
        <CustomizeBlock id="myroom-character-pick" title="캐릭터 고르기">
          <CharacterPicker selected={selected} labelledBy="myroom-character-pick" />
        </CustomizeBlock>
        <CustomizeBlock id="myroom-nickname" title="닉네임 바꾸기" description={nicknameHint(auth.status === "signedIn")}>
          <NicknameEditor />
        </CustomizeBlock>
      </div>
    </MyRoomSection>
  );
}

/** 무대: 캐릭터를 크게 가운데에, 아래에 이름표(닉네임이 있으면 닉네임, 없으면 캐릭터 이름) */
function CharacterStage({ selected, nickname }: { selected: CharacterId; nickname: string | null | undefined }) {
  const character = characterById(selected);
  const name = nickname || character.label;
  return (
    <div className="flex flex-col items-center gap-1 pt-1 lg:pt-2">
      <div className="relative h-44 w-44 sm:h-52 sm:w-52 lg:h-64 lg:w-64">
        <svg aria-hidden viewBox="0 0 100 10" className="absolute bottom-0 left-1/2 h-2.5 w-3/5 -translate-x-1/2 text-muted">
          <path d="M3 6c14-3 30-3 47-2 16 0 31 1 46 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <LivingCharacter
          id={selected}
          alt={`내 캐릭터 ${character.label}`}
          priority
          sizes="(min-width: 1024px) 256px, (min-width: 640px) 208px, 176px"
        />
      </div>
      <p className={`${titleClass} mt-2 max-w-full truncate px-2 text-3xl lg:text-4xl`}>{name}</p>
      <p className="min-h-5 text-sm text-muted">
        {nickname ? `키캡 캐릭터 ${character.label}` : nickname === null ? "닉네임을 정하면 여기에 보여요." : ""}
      </p>
    </div>
  );
}

/** 키캡 셋 중 하나를 누른 채로 두는 선택기(라디오 그룹: 화살표·Home·End 로 고른다) */
function CharacterPicker({ selected, labelledBy }: { selected: CharacterId; labelledBy: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = CHARACTERS.findIndex((c) => c.id === selected);
    const next = radioKeyIndex(e.key, current, CHARACTERS.length);
    if (next === null) return;
    e.preventDefault();
    choose(CHARACTERS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-3 gap-3" onKeyDown={onKeyDown}>
      {CHARACTERS.map((c, i) => {
        const on = c.id === selected;
        return (
          <button
            key={c.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            data-pressed={on}
            onClick={() => choose(c.id)}
            className={`keycap min-h-20 min-w-0 flex-col gap-0.5 px-2 pt-3 pb-3 lg:min-h-24 ${on ? "keycap-primary" : ""}`}
          >
            <Image src={c.src} alt="" width={44} height={44} sizes="44px" className="h-10 w-10 object-contain lg:h-11 lg:w-11" />
            <span className="text-sm">{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}
