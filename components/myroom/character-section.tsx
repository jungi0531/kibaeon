"use client";

import Image from "next/image";
import { useAuth } from "@/components/use-auth";
import { useCharacter } from "@/components/use-character";
import { titleClass } from "@/components/ui";
import { saveProfileCharacter } from "@/lib/auth/store";
import { setCharacter } from "@/lib/character-store";
import { CHARACTERS, characterById, type CharacterId } from "@/lib/characters";
import { playKeySound, prepareSound } from "@/lib/sound";
import { MyRoomSection } from "./section";

/** 고르기: 이 브라우저(localStorage) + 로그인했으면 프로필에도(실패는 조용히 무시) */
const choose = (id: CharacterId) => {
  setCharacter(id);
  void saveProfileCharacter(id);
};

export function CharacterSection() {
  const auth = useAuth();
  const selected = useCharacter();
  const character = characterById(selected);

  return (
    <MyRoomSection
      id="myroom-character"
      title="내 캐릭터"
      description={auth.status === "signedIn" ? "로그인한 곳 어디서나 같은 캐릭터가 나와요." : "이 브라우저에 저장돼요."}
    >
      <div className="flex items-center gap-5 lg:flex-col lg:gap-3">
        <div className="relative h-32 w-32 shrink-0 lg:h-52 lg:w-52">
          <svg aria-hidden viewBox="0 0 100 10" className="absolute bottom-0 left-1/2 h-2 w-3/5 -translate-x-1/2 text-muted">
            <path d="M3 6c14-3 30-3 47-2 16 0 31 1 46 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <div className="relative h-full w-full motion-safe:animate-bob">
            <Image src={character.src} alt={`내 캐릭터 ${character.label}`} fill priority sizes="(min-width: 1024px) 208px, 128px" className="object-contain" />
          </div>
        </div>
        <p className={`${titleClass} text-3xl lg:text-4xl`}>{character.label}</p>
      </div>
      <CharacterPicker selected={selected} />
    </MyRoomSection>
  );
}

/** 키캡 셋 중 하나를 누른 채로 두는 선택기 */
function CharacterPicker({ selected }: { selected: CharacterId }) {
  return (
    <div role="radiogroup" aria-label="캐릭터 고르기" className="grid grid-cols-3 gap-3">
      {CHARACTERS.map((c) => {
        const on = c.id === selected;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            data-pressed={on}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              prepareSound();
              playKeySound();
            }}
            onClick={() => choose(c.id)}
            className={`keycap min-h-20 flex-col gap-0.5 px-2 pt-4 pb-3 lg:min-h-24 ${on ? "keycap-primary" : ""}`}
          >
            <span aria-hidden className="keycap-legend">
              {c.letter}
            </span>
            <Image src={c.src} alt="" width={44} height={44} sizes="44px" className="h-10 w-10 object-contain lg:h-11 lg:w-11" />
            <span className="text-sm">{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}
