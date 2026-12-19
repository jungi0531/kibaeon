"use client";

import Image from "next/image";
import { PlayerName } from "@/components/duel/player-name";
import { CrownIcon } from "@/components/paper/icons";
import { DrawnKeycap } from "@/components/paper/drawn-keycap";
import { Keycap } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { DEFAULT_CHARACTER, characterById } from "@/lib/characters";
import { disambiguateNicknames } from "@/lib/duel/nicknames";
import { QUIZ_MAX_PLAYERS, type QuizPack, type QuizQuestionCount } from "@/lib/quiz/config";
import { hostOfQuizRoom, seatedQuizMembers } from "@/lib/quiz/room";
import { QUIZ_RULES, quizPackBadge, quizStartLabel, quizWaitingHint } from "@/lib/quiz/view";
import { CopyInviteButton } from "./copy-invite-button";
import { QuizCountPicker } from "./quiz-count-picker";
import { QuizPackPicker } from "./quiz-pack-picker";
import type { QuizRoom } from "./use-quiz-room";

/** 대기실: 초대 링크 복사 + 참가자 1~4명(혼자서도 시작) + 팩·문제 수(방장) + 시작 버튼 */
export function QuizWaiting({ code, room }: { code: string; room: QuizRoom }) {
  const { state, canStart, isHost } = room;
  const seats = seatedQuizMembers(state);
  const names = disambiguateNicknames(seats);
  const hostId = hostOfQuizRoom(state);
  const empty = QUIZ_MAX_PLAYERS - seats.length;

  return (
    <div data-testid="quiz-waiting" className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr] lg:gap-8">
      <InviteCard code={code} count={room.questionCount} pack={room.pack} />

      <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={titleClass + " text-3xl lg:text-4xl"}>
            참가자 {seats.length}/{QUIZ_MAX_PLAYERS}
          </h2>
          <span
            data-testid="quiz-count-badge"
            className="inline-flex items-center rounded-full border-2 border-border bg-bg px-2.5 py-0.5 font-sans text-plain-xs font-semibold text-fg lg:text-plain-sm"
          >
            {quizPackBadge(room.pack, room.questionCount)}
          </span>
        </div>

        <ul className="grid grid-cols-2 gap-3 lg:gap-4">
          {seats.map((m) => {
            const c = characterById(m.character ?? DEFAULT_CHARACTER);
            const isMe = m.playerId === state.meId;
            return (
              <SketchPanel
                as="li"
                key={m.playerId}
                tone="soft"
                data-testid="quiz-seat"
                className={"flex flex-col items-center gap-2 p-3 text-center " + (isMe ? "border-fg" : "")}
              >
                <div className="relative h-14 w-14 lg:h-16 lg:w-16">
                  <Image src={c.src} alt={c.label} fill sizes="64px" className="object-contain" />
                </div>
                <div className="flex max-w-full items-center gap-1">
                  {m.playerId === hostId && <CrownIcon label="방장" className="h-4 w-4 text-accent" />}
                  <PlayerName name={names.get(m.playerId) ?? m.nickname} isMe={isMe} className="truncate font-semibold" />
                </div>
              </SketchPanel>
            );
          })}
          {Array.from({ length: empty }).map((_, i) => (
            <li
              key={"empty-" + i}
              className="flex min-h-28 flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-bg/50 p-3 text-sm text-muted"
            >
              빈 자리
            </li>
          ))}
        </ul>

        {isHost && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <QuizPackPicker value={room.pack} onChange={room.setPack} label="사자성어 팩 선택" />
            <QuizCountPicker value={room.questionCount} onChange={room.setQuestionCount} label="문제 수 선택" />
          </div>
        )}

        <p role="status" className="text-sm text-muted">
          {quizWaitingHint(seats.length, isHost)}
        </p>

        {isHost && (
          <Keycap
            variant="primary"
            size="lg"
            data-testid="quiz-start"
            disabled={!canStart}
            onClick={() => room.startGame("normal")}
            className="w-full"
          >
            {quizStartLabel(seats.length)}
          </Keycap>
        )}
      </SketchPanel>
    </div>
  );
}

function InviteCard({ code, count, pack }: { code: string; count: QuizQuestionCount; pack: QuizPack }) {
  return (
    <SketchPanel className="flex flex-col gap-4 p-5 lg:p-8">
      <div>
        <p className="text-xs text-muted">초대 코드</p>
        <div className="mt-2 flex items-center gap-1.5" data-testid="quiz-room-code">
          {Array.from(code).map((ch, i) => (
            <DrawnKeycap key={i} label={ch} mono className="h-10 w-10 text-plain-lg lg:h-12 lg:w-12 lg:text-plain-xl" />
          ))}
        </div>
      </div>

      <CopyInviteButton code={code} count={count} pack={pack}>
        초대 링크 복사
      </CopyInviteButton>

      <div className="rounded-xl border-2 border-border bg-bg/60 p-3.5 text-sm text-muted">
        <p className="font-semibold text-fg">게임 규칙</p>
        <ul className="mt-1.5 flex flex-col gap-1 font-sans text-plain-xs leading-relaxed lg:text-plain-sm">
          {QUIZ_RULES.map((rule) => (
            <li key={rule}>• {rule}</li>
          ))}
        </ul>
      </div>
    </SketchPanel>
  );
}
