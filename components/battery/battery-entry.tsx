"use client";

/**
 * 배터리 방 만들기·코드로 들어가기(/battery). 방 코드 규칙·닉네임 저장은 대결과 같다.
 * 배터리 방은 Realtime 만 쓰므로 DB 기록(rooms)·로비 공개는 하지 않는다.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NicknameForm } from "@/components/duel/nickname-form";
import { useGuest } from "@/components/duel/use-guest";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { textFieldBase } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { withPreview } from "@/lib/auth/preview";
import { welcomeHref } from "@/lib/auth/welcome";
import { saveNickname } from "@/lib/duel/guest-store";
import { DEFAULT_BATTERY_WORD_PACKS, serializeWordPacksParam, type BatteryWordPackId } from "@/lib/battery/words";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { rememberCreatedRoom } from "@/lib/realtime/created-room-store";
import { WordPackPicker } from "./word-pack-picker";

function useCreateBatteryRoom(wordPacks: readonly BatteryWordPackId[]) {
  const router = useRouter();
  return (nickname: string) => {
    saveNickname(nickname);
    const code = generateRoomCode();
    const param = serializeWordPacksParam(wordPacks);
    rememberCreatedRoom("battery", code);
    router.push(param ? `/battery/${code}?packs=${encodeURIComponent(param)}` : `/battery/${code}`);
  };
}

export function BatteryCreateForm() {
  const guest = useGuest();
  const auth = useAuth();
  const [wordPacks, setWordPacks] = useState<BatteryWordPackId[]>(() => [...DEFAULT_BATTERY_WORD_PACKS]);
  const create = useCreateBatteryRoom(wordPacks);

  if (guest === undefined || auth.status === "loading") return <p className="text-sm text-muted">불러오는 중…</p>;

  if (auth.status === "signedIn" && auth.nickname === null) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm">방을 만들기 전에 다른 사람에게 보일 닉네임을 정해요.</p>
        <KeycapLink href={welcomeHref("/battery")} variant="primary" size="lg" className="w-full">
          닉네임 정하기
        </KeycapLink>
      </div>
    );
  }

  if (auth.status === "signedIn" && auth.nickname !== null) {
    const nickname = auth.nickname;
    return (
      <div className="flex flex-col gap-3">
        <WordPackPicker value={wordPacks} onChange={setWordPacks} />
        <p className="text-sm">
          <span className="font-semibold">{nickname}</span> 닉네임으로 함께해요.{" "}
          <Link href={withPreview("/me", auth.preview)} className="text-muted underline underline-offset-4 hover:text-fg">
            바꾸기
          </Link>
        </p>
        <Keycap variant="primary" size="lg" data-testid="battery-create-submit" onClick={() => create(nickname)} className="w-full">
          배터리 방 만들기
        </Keycap>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <WordPackPicker value={wordPacks} onChange={setWordPacks} />
      <NicknameForm key={guest?.nickname ?? ""} initial={guest?.nickname ?? ""} submitLabel="배터리 방 만들기" testId="battery-create" onSubmit={create} />
    </div>
  );
}

/** 방 코드 입력칸 + 들어가기(코드가 맞으면 onGo) */
export function BatteryCodeFields({ onGo }: { onGo: (code: string) => void }) {
  const [code, setCode] = useState("");
  const normalized = normalizeRoomCode(code);
  const valid = isValidRoomCode(normalized);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onGo(normalized);
      }}
    >
      <label className="flex flex-col gap-2">
        <span className="text-sm">방 코드 {ROOM_CODE_LENGTH}자리</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="예: K7P2QX"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={ROOM_CODE_LENGTH + 2}
          data-testid="battery-code-input"
          className={`${textFieldBase} font-mono tracking-widest uppercase`}
        />
      </label>
      <Keycap type="submit" disabled={!valid} data-testid="battery-code-submit" className="w-full">
        들어가기
      </Keycap>
    </form>
  );
}

export function BatteryCodeForm() {
  const router = useRouter();
  return <BatteryCodeFields onGo={(code) => router.push(`/battery/${code}`)} />;
}
