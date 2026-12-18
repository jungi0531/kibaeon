"use client";

/** 방 만들기·코드로 입장: 로비("/")와 /duel 이 같이 쓴다 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Keycap } from "@/components/paper/keycap";
import { CreateRoomFrame } from "@/components/room-create/create-frame";
import { textFieldBase } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { saveNickname } from "@/lib/duel/guest-store";
import { recordRoom } from "@/lib/duel/records";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { createIdentity } from "@/lib/lobby/create-card";
import { rememberLobbyPublic } from "@/lib/lobby/public-store";
import { rememberCreatedRoom } from "@/lib/realtime/created-room-store";
import { useGuest } from "./use-guest";

/** 방 만들기 흐름: 닉네임 저장 → 코드 생성 → 기록 → (공개 여부는 이 탭에만) → 방으로 */
export function useCreateRoom() {
  const router = useRouter();
  return (nickname: string, open: boolean) => {
    saveNickname(nickname);
    const room = generateRoomCode();
    void recordRoom(room);
    rememberLobbyPublic(room, open);
    rememberCreatedRoom("duel", room);
    router.push(`/duel/${room}`);
  };
}

function PublicCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">공개 설정</legend>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm select-none">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded-sm border-2 border-fg accent-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
        />
        <span className="flex flex-col">
          <span>로비에 공개</span>
          <span className="text-xs text-muted">켜 두면 처음 화면의 방 목록에 보여요. 끄면 초대 링크로만 들어와요.</span>
        </span>
      </label>
    </fieldset>
  );
}

/** 맞대결 방 만들기. showProfileNickname: 로그인 닉네임·바꾸기 줄(로비는 왼쪽 프로필 카드가 있어 끈다) */
export function CreateRoomForm({ showProfileNickname = true }: { showProfileNickname?: boolean }) {
  const guest = useGuest();
  const auth = useAuth();
  const createRoom = useCreateRoom();
  const [open, setOpen] = useState(true);

  return (
    <CreateRoomFrame
      mode="duel"
      identity={createIdentity(auth, guest)}
      options={<PublicCheckbox checked={open} onChange={setOpen} />}
      showProfileNickname={showProfileNickname}
      preview={auth.status === "signedIn" && auth.preview}
      onCreate={(nickname) => createRoom(nickname, open)}
    />
  );
}

export function CodeJoinForm({ autoFocus = false, pathFor = (code) => `/duel/${code}` }: { autoFocus?: boolean; /** 코드 → 방 주소(기본: 맞대결 방) */ pathFor?: (code: string) => string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const normalized = normalizeRoomCode(code);
  const valid = isValidRoomCode(normalized);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push(pathFor(normalized));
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
          autoFocus={autoFocus}
          enterKeyHint="go"
          maxLength={ROOM_CODE_LENGTH + 2}
          className={`${textFieldBase} font-mono tracking-widest uppercase`}
        />
      </label>
      <Keycap type="submit" disabled={!valid} className="w-full">
        들어가기
      </Keycap>
    </form>
  );
}
