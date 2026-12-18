"use client";

/**
 * 배터리 방 만들기·코드로 들어가기(/battery). 방 코드 규칙·닉네임 저장은 대결과 같다.
 * 배터리 방은 Realtime 만 쓰므로 DB 기록(rooms)·로비 공개는 하지 않는다.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useGuest } from "@/components/duel/use-guest";
import { Keycap } from "@/components/paper/keycap";
import { CreateRoomFrame } from "@/components/room-create/create-frame";
import { textFieldBase } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { saveNickname } from "@/lib/duel/guest-store";
import { DEFAULT_BATTERY_WORD_PACKS, serializeWordPacksParam, type BatteryWordPackId } from "@/lib/battery/words";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { createIdentity } from "@/lib/lobby/create-card";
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

/** 배터리 방 만들기. showProfileNickname: 로그인 닉네임·바꾸기 줄(로비는 왼쪽 프로필 카드가 있어 끈다) */
export function BatteryCreateForm({ showProfileNickname = true }: { showProfileNickname?: boolean }) {
  const guest = useGuest();
  const auth = useAuth();
  const [wordPacks, setWordPacks] = useState<BatteryWordPackId[]>(() => [...DEFAULT_BATTERY_WORD_PACKS]);
  const create = useCreateBatteryRoom(wordPacks);

  return (
    <CreateRoomFrame
      mode="battery"
      identity={createIdentity(auth, guest)}
      options={<WordPackPicker value={wordPacks} onChange={setWordPacks} />}
      showProfileNickname={showProfileNickname}
      preview={auth.status === "signedIn" && auth.preview}
      onCreate={create}
    />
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
