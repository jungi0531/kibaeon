"use client";

import Image from "next/image";
import { useState } from "react";
import { CodeJoinForm, CreateRoomForm } from "@/components/duel/room-entry";
import { BoltIcon, CrownIcon, HourglassIcon, PeopleIcon } from "@/components/paper/icons";
import { joinPathFor, ModePicker, type RoomMode } from "./mode-picker";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { BatteryCreateForm } from "@/components/battery/battery-entry";
import { QuizCreateForm } from "@/components/quiz/quiz-entry";
import { DrawnKeycap } from "@/components/paper/drawn-keycap";
import { SketchPanel, SketchRule } from "@/components/paper/sketch-panel";
import { CreateModeStack } from "@/components/room-create/create-mode-stack";
import { titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { characterById } from "@/lib/characters";
import { createIntro } from "@/lib/lobby/create-card";
import { canJoin, type LobbyEntry } from "@/lib/lobby/listing";
import { isDemoMode } from "@/lib/supabase/config";
import { useLobbyEntries } from "./use-lobby-entries";

type Sheet = "create" | "code" | null;

/** 로비 오른쪽: 멀티플레이 키캡(방 만들기·방 참가) + 열린 방 목록. 방 만들기·방 참가 안에서 맞대결/배터리 쟁탈전을 고른다 */
export function RoomPanel() {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [mode, setMode] = useState<RoomMode>("duel");
  const auth = useAuth();
  const toggle = (next: Exclude<Sheet, null>) => setSheet((cur) => (cur === next ? null : next));

  return (
    <SketchPanel aria-labelledby="room-list-title" className="flex flex-col gap-4 p-4 lg:min-h-[36rem] lg:gap-6 lg:p-8">
      <div className="grid grid-cols-2 gap-2 lg:gap-4">
        <Keycap
          variant="primary"
          aria-expanded={sheet === "create"}
          aria-controls="lobby-sheet"
          data-pressed={sheet === "create"}
          onClick={() => toggle("create")}
          className="px-1 text-sm whitespace-nowrap lg:min-h-16 lg:text-2xl"
        >
          방 만들기
        </Keycap>
        <Keycap
          aria-expanded={sheet === "code"}
          aria-controls="lobby-sheet"
          data-pressed={sheet === "code"}
          onClick={() => toggle("code")}
          className="px-1 text-sm whitespace-nowrap lg:min-h-16 lg:text-2xl"
        >
          방 참가
        </Keycap>
      </div>

      <div id="lobby-sheet">
        {sheet && (
          <SketchPanel tone="soft" className="flex flex-col gap-3 p-4 [--sketch-fill:var(--color-bg)] lg:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className={`${titleClass} text-2xl`}>{sheet === "create" ? "방 만들기" : "방 참가"}</h3>
              <Keycap size="sm" onClick={() => setSheet(null)} className="min-w-16 pt-3">
                닫기
              </Keycap>
            </div>
            <ModePicker value={mode} onChange={setMode} name={`lobby-${sheet}-mode`} />
            {sheet === "create" ? (
              <LobbyCreateBody mode={mode} intro={createIntro(auth)} />
            ) : (
              <>
                <p className="text-sm text-muted">친구에게 받은 방 코드로 들어가요. 초대 링크로 들어오면 모드는 자동으로 정해져요.</p>
                <CodeJoinForm autoFocus pathFor={(code) => joinPathFor(mode, code)} />
              </>
            )}
          </SketchPanel>
        )}
      </div>

      <RoomList />
    </SketchPanel>
  );
}

/**
 * 방 만들기 시트 본문: 안내 문구 + 세 모드 폼 겹침 스택(탭을 바꿔도 버튼·방 목록이 움직이지 않는다).
 * 로그인 닉네임은 왼쪽 프로필 카드에 이미 있으므로 폼 안 닉네임·바꾸기 줄은 끈다.
 */
export function LobbyCreateBody({ mode, intro }: { mode: RoomMode; intro: string }) {
  return (
    <>
      <p className="text-sm text-muted">{intro}</p>
      <CreateModeStack
        active={mode}
        panels={{
          duel: <CreateRoomForm showProfileNickname={false} />,
          battery: <BatteryCreateForm showProfileNickname={false} />,
          quiz: <QuizCreateForm showProfileNickname={false} />,
        }}
      />
    </>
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
          <span className="shrink-0 font-mono text-plain-xs font-normal text-muted">{entry.code}</span>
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
