"use client";

/** 방 만들기·코드로 입장: 로비("/")와 /duel 이 같이 쓴다 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { textFieldBase } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { withPreview } from "@/lib/auth/preview";
import { welcomeHref } from "@/lib/auth/welcome";
import { saveNickname } from "@/lib/duel/guest-store";
import { recordRoom } from "@/lib/duel/records";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { rememberLobbyPublic } from "@/lib/lobby/public-store";
import { rememberCreatedRoom } from "@/lib/realtime/created-room-store";
import { NicknameForm } from "./nickname-form";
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
  );
}

export function CreateRoomForm() {
  const guest = useGuest();
  const auth = useAuth();
  const createRoom = useCreateRoom();
  const [open, setOpen] = useState(true);
  const checkbox = <PublicCheckbox checked={open} onChange={setOpen} />;

  if (guest === undefined || auth.status === "loading") return <p className="text-sm text-muted">불러오는 중…</p>;

  if (auth.status === "signedIn" && auth.nickname === null) {
    // 로그인했는데 닉네임이 없으면 먼저 정한다(구글 이름을 대신 쓰지 않는다)
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm">방을 만들기 전에 다른 사람에게 보일 닉네임을 정해요.</p>
        <KeycapLink href={welcomeHref("/duel")} variant="primary" size="lg" className="w-full">
          닉네임 정하기
        </KeycapLink>
      </div>
    );
  }

  if (auth.status === "signedIn" && auth.nickname !== null) {
    const nickname = auth.nickname;
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm">
          <span className="font-semibold">{nickname}</span> 닉네임으로 대결해요.{" "}
          <Link href={withPreview("/me", auth.preview)} className="text-muted underline underline-offset-4 hover:text-fg">
            바꾸기
          </Link>
        </p>
        {checkbox}
        <Keycap variant="primary" size="lg" onClick={() => createRoom(nickname, open)} className="w-full">
          방 만들기
        </Keycap>
      </div>
    );
  }

  return (
    <NicknameForm
      key={guest?.nickname ?? ""}
      initial={guest?.nickname ?? ""}
      submitLabel="방 만들기"
      beforeSubmit={checkbox}
      onSubmit={(nickname) => createRoom(nickname, open)}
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
