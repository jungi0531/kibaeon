"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CodeJoinForm, CreateRoomForm } from "@/components/duel/room-entry";
import { BoltIcon, CrownIcon, HourglassIcon, PeopleIcon } from "@/components/paper/icons";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { DrawnKeycap } from "@/components/paper/drawn-keycap";
import { SketchPanel, SketchRule } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { characterById } from "@/lib/characters";
import { canJoin, type LobbyEntry } from "@/lib/lobby/listing";
import { LOBBY_SHORTCUTS, lobbyShortcut, type LobbyAction } from "@/lib/lobby/shortcuts";
import { isDemoMode } from "@/lib/supabase/config";
import { useLobbyEntries } from "./use-lobby-entries";

type Sheet = "create" | "code" | null;

const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** 로비 오른쪽: 방 만들기·코드로 입장·혼자 연습 키캡 + 열린 방 목록 */
export function RoomPanel() {
  const router = useRouter();
  const [sheet, setSheet] = useState<Sheet>(null);
  const toggle = (next: Exclude<Sheet, null>) => setSheet((cur) => (cur === next ? null : next));

  // 키캡 각인과 같은 단축키(N·J·P)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action: LobbyAction | null = lobbyShortcut({
        code: e.code,
        editable: isEditable(e.target),
        composing: e.isComposing || e.keyCode === 229,
        modifier: e.ctrlKey || e.metaKey || e.altKey,
        repeat: e.repeat,
      });
      if (!action) return;
      e.preventDefault();
      if (action === "practice") router.push("/practice");
      else setSheet((cur) => (cur === action ? null : action));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <SketchPanel aria-labelledby="room-list-title" className="flex flex-col gap-4 p-4 lg:min-h-[36rem] lg:gap-6 lg:p-8">
      <div className="grid grid-cols-3 gap-2 lg:gap-4">
        <Keycap
          variant="primary"
          legend={LOBBY_SHORTCUTS.create.legend}
          aria-expanded={sheet === "create"}
          aria-controls="lobby-sheet"
          data-pressed={sheet === "create"}
          onClick={() => toggle("create")}
          className="px-1 text-sm whitespace-nowrap lg:min-h-16 lg:text-lg"
        >
          방 만들기
        </Keycap>
        <Keycap
          legend={LOBBY_SHORTCUTS.code.legend}
          aria-expanded={sheet === "code"}
          aria-controls="lobby-sheet"
          data-pressed={sheet === "code"}
          onClick={() => toggle("code")}
          className="px-1 text-sm whitespace-nowrap lg:min-h-16 lg:text-lg"
        >
          코드로 입장
        </Keycap>
        <KeycapLink href="/practice" legend={LOBBY_SHORTCUTS.practice.legend} className="px-1 text-sm whitespace-nowrap lg:min-h-16 lg:text-lg">
          혼자 연습
        </KeycapLink>
      </div>

      <div id="lobby-sheet">
        {sheet && (
          <SketchPanel tone="soft" className="flex flex-col gap-3 p-4 [--sketch-fill:var(--color-bg)] lg:p-6">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className={`${titleClass} text-2xl`}>{sheet === "create" ? "방 만들기" : "코드로 입장"}</h3>
              <button
                type="button"
                onClick={() => setSheet(null)}
                className="rounded-md text-sm text-muted underline underline-offset-4 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              >
                닫기
              </button>
            </div>
            {sheet === "create" ? (
              <>
                <p className="text-sm text-muted">방을 만들고 초대 링크를 친구에게 보내요. 회원가입은 필요 없어요.</p>
                <CreateRoomForm />
              </>
            ) : (
              <CodeJoinForm autoFocus />
            )}
          </SketchPanel>
        )}
      </div>

      <RoomList />
    </SketchPanel>
  );
}

function RoomList() {
  const entries = useLobbyEntries();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-2">
        <h2 id="room-list-title" className={`${titleClass} text-3xl lg:text-4xl`}>
          방 목록
        </h2>
        <p className="pb-1 text-sm text-muted tabular-nums">
          {entries === null ? "" : `열린 방 ${entries.length}개`}
          {isDemoMode() && <span className="ml-2 text-xs">(데모: 이 브라우저 탭끼리만)</span>}
        </p>
      </div>
      <SketchRule />

      {entries === null ? (
        <p role="status" className="py-8 text-center text-muted">
          방 목록을 불러오는 중…
        </p>
      ) : entries.length === 0 ? (
        <SketchPanel tone="dashed" double={false} className="flex flex-col items-center gap-3 px-4 py-10 text-center">
          <div aria-hidden className="flex gap-2">
            <DrawnKeycap label="?" tone="ghost" className="h-10 w-10 text-2xl text-muted" />
            <DrawnKeycap label="?" tone="ghost" className="h-10 w-10 -rotate-6 text-2xl text-muted" />
          </div>
          <p className="text-muted">지금 열린 방이 없어요. 방을 만들어 친구를 불러보세요</p>
        </SketchPanel>
      ) : (
        <ul aria-live="polite" className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {entries.map((entry) => (
            <RoomRow key={entry.code} entry={entry} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RoomRow({ entry }: { entry: LobbyEntry }) {
  const host = characterById(entry.character);
  const joinable = canJoin(entry);
  const waiting = entry.phase === "waiting";

  return (
    <SketchPanel as="li" tone="soft" className="flex items-center gap-3 p-3 lg:p-4">
      <Image src={host.src} alt="" width={48} height={48} sizes="48px" className="h-11 w-11 shrink-0 object-contain lg:h-12 lg:w-12" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex min-w-0 items-center gap-1.5">
          <CrownIcon label="방장" className="h-4 w-4 shrink-0 text-muted" />
          <span className="truncate font-semibold lg:text-lg">{entry.hostNickname}</span>
          <span className="shrink-0 font-mono text-xs text-muted">{entry.code}</span>
        </p>
        <p className="flex items-center gap-3 text-sm text-muted">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <PeopleIcon className="h-4 w-4" />
            <span className="sr-only">인원</span>
            {entry.players}/2
          </span>
          <span className={`inline-flex items-center gap-1 ${waiting ? "text-fg" : ""}`}>
            {waiting ? <HourglassIcon className="h-4 w-4" /> : <BoltIcon className="h-4 w-4" />}
            {waiting ? "대기중" : "게임중"}
          </span>
        </p>
      </div>
      <KeycapLink
        href={`/duel/${entry.code}`}
        variant={joinable ? "primary" : "default"}
        disabled={!joinable}
        size="sm"
        aria-label={`${entry.hostNickname}님의 방 입장`}
        className="shrink-0 px-4 lg:min-h-11 lg:text-base"
      >
        입장
      </KeycapLink>
    </SketchPanel>
  );
}
