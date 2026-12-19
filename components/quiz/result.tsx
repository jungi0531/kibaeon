"use client";

import { useState } from "react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { BoltIcon, PencilIcon, QuizIcon } from "@/components/paper/icons";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { characterById } from "@/lib/characters";
import { disambiguateNicknames } from "@/lib/duel/nicknames";
import { canRematchMissed, isSoloQuizGame, missedQuestionsOf, type QuizGame } from "@/lib/quiz/engine";
import { seatedQuizMembers } from "@/lib/quiz/room";
import { computeQuizTitles, quizWinnerIds, rankQuizPlayers, type QuizTitleKind } from "@/lib/quiz/ranking";
import {
  filterReviewRecords,
  formatElapsedSec,
  quizSoloHeadline,
  quizSoloRematchLabel,
  quizSoloSummary,
  formatEumhunLine,
  quizWinnerHeadline,
  type QuizSoloSummary,
  type ReviewTab,
} from "@/lib/quiz/view";
import { CopyInviteButton } from "./copy-invite-button";
import type { QuizRoom } from "./use-quiz-room";

/** 파티 칭호 선 아이콘(이모지 대신) */
const TITLE_ICONS: Record<QuizTitleKind, typeof BoltIcon> = {
  fastest: BoltIcon,
  noHint: QuizIcon,
  passionate: PencilIcon,
};

/**
 * 단어 퀴즈전 결과 & 복습 화면.
 * - 상단 고정(Above-the-fold): 1~4위 순위표 + 조건부 파티 칭호 + 바로 재시작 버튼
 * - 혼자 판(참가 인원 game.players 1명): 순위·우승·칭호 대신 맞힌 개수 요약 + 다시 도전/친구 초대
 * - 하단: 이번 판 사자성어 복습 리스트 (아쉬운 문제 / 전체 탭, 모바일 360px 안전 2줄 카드)
 */
export function QuizResult({ room, game, code }: { room: QuizRoom; game: QuizGame; code: string }) {
  const meId = room.state.meId;
  const soloSummary = isSoloQuizGame(game) ? quizSoloSummary(game) : null;
  // 복습 기준: 혼자 판은 그 판을 푼 사람(결과 중 들어온 친구가 봐도 같은 내용), 여럿 판은 나
  const reviewerId = soloSummary?.playerId ?? meId;
  const ranked = rankQuizPlayers(game.players, meId);
  const names = disambiguateNicknames(game.players.map((p, i) => ({ playerId: p.id, nickname: p.nickname, joinedAt: i })));
  const titles = computeQuizTitles(game.players, game.records);

  const missedRoomWide = missedQuestionsOf(game);
  const showMissedRematch = room.isHost && canRematchMissed(game);
  const asked = room.state.rematchAskedBy.includes(meId);

  const myMissedCount = filterReviewRecords(game.records, "missed", reviewerId).length;
  const [tab, setTab] = useState<ReviewTab>(myMissedCount > 0 ? "missed" : "all");
  const visibleRecords = filterReviewRecords(game.records, tab, reviewerId);

  const headline = quizWinnerHeadline(
    quizWinnerIds(ranked).map((id) => names.get(id) ?? ranked.find((r) => r.id === id)?.nickname ?? "참가자"),
  );

  return (
    <div data-testid="quiz-result" className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      {soloSummary ? (
        <SoloSummaryPanel
          room={room}
          game={game}
          code={code}
          summary={soloSummary}
          showMissedRematch={showMissedRematch}
          missedCount={missedRoomWide.length}
          asked={asked}
        />
      ) : (
        /* 상단 고정: 순위표 + 파티 칭호 + 바로 다시 하기 */
        <SketchPanel className="flex flex-col gap-4 p-4 sm:p-6 lg:p-8">
          <div className="text-center">
            <p className="text-xs text-muted">사자성어 단어 퀴즈전 결과</p>
            <h2 className={titleClass + " mt-0.5 text-3xl lg:text-4xl"}>{headline}</h2>
          </div>

          <ol className="flex flex-col gap-2">
            {ranked.map((row) => (
              <SketchPanel
                as="li"
                key={row.id}
                tone="soft"
                data-testid="quiz-rank"
                data-player={row.id}
                data-rank={row.rank}
                className={
                  "grid grid-cols-[1.75rem_2.5rem_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-2 sm:gap-3 sm:px-3.5 " +
                  (row.isMe ? "border-fg" : "")
                }
              >
                <span className="font-hand text-2xl font-bold lg:text-3xl">{row.rank}</span>
                <div className="w-10 lg:w-12">
                  <KeycapCharacter
                    state={row.winner ? "win" : "idle"}
                    character={row.character}
                    name={characterById(row.character).label}
                  />
                </div>
                <div className="flex min-w-0 flex-col">
                  <PlayerName name={names.get(row.id) ?? row.nickname} isMe={row.isMe} className="truncate font-semibold" />
                  <span className="font-sans text-plain-xs text-muted">
                    정답 {row.correctCount} · 노힌트 {row.noHintCount}
                    {row.avgElapsedMs !== null ? " · 평균 " + formatElapsedSec(row.avgElapsedMs) : ""}
                  </span>
                </div>
                <span className="font-mono text-plain-base font-bold text-fg tabular-nums sm:text-plain-lg">
                  {row.score}점
                </span>
              </SketchPanel>
            ))}
          </ol>

          {titles.length > 0 && (
            <div data-testid="quiz-titles" className="flex flex-wrap items-center justify-center gap-2">
              {titles.map((t) => {
                const TitleIcon = TITLE_ICONS[t.kind];
                return (
                  <span
                    key={t.kind}
                    data-testid={"quiz-title-" + t.kind}
                    className="inline-flex items-center gap-1 rounded-full border-2 border-border bg-bg px-3 py-1 font-sans text-plain-xs font-semibold text-fg"
                  >
                    <TitleIcon className="h-3.5 w-3.5 text-accent" />
                    <span>{t.label}</span>
                    <span className="text-muted">·</span>
                    <span>{names.get(t.playerId) ?? ""}</span>
                    <span className="text-muted">({t.detail})</span>
                  </span>
                );
              })}
            </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Keycap
              variant="primary"
              size="lg"
              data-testid="quiz-rematch-normal"
              disabled={room.isHost ? !room.canStart : asked}
              onClick={() => room.rematch("normal")}
              className="w-full"
            >
              {room.isHost ? "새 문제로 다시 하기" : asked ? "방장에게 요청했어요" : "다시 하기 요청"}
            </Keycap>
            {showMissedRematch ? (
              <Keycap
                size="lg"
                data-testid="quiz-rematch-missed"
                disabled={!room.canStart}
                onClick={() => room.rematch("missed")}
                className="w-full"
              >
                못 맞힌 문제만 다시 풀기 ({missedRoomWide.length})
              </Keycap>
            ) : (
              <KeycapLink href="/" size="lg" className="w-full">
                로비로
              </KeycapLink>
            )}
          </div>
          {showMissedRematch && (
            <KeycapLink href="/" size="md" className="w-full">
              로비로
            </KeycapLink>
          )}
          {room.isHost && room.state.rematchAskedBy.length > 0 && (
            <p role="status" className="text-center text-sm text-muted">
              친구가 한 판 더 하자고 해요!
            </p>
          )}
        </div>
      </SketchPanel>
      )}

      {/* 하단: 이번 판 사자성어 복습 리스트 */}
      <SketchPanel className="flex flex-col gap-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={titleClass + " text-2xl lg:text-3xl"}>이번 판 사자성어 복습</h3>
          <div role="tablist" aria-label="복습 필터" className="flex items-center gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "missed"}
              data-testid="quiz-review-tab-missed"
              onClick={() => setTab("missed")}
              className={
                "cursor-pointer rounded-lg border-2 px-2.5 py-1 font-sans text-plain-xs font-semibold transition-colors " +
                (tab === "missed" ? "border-fg bg-surface text-fg" : "border-border bg-bg/60 text-muted hover:border-muted")
              }
            >
              아쉬운 문제 ({myMissedCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              data-testid="quiz-review-tab-all"
              onClick={() => setTab("all")}
              className={
                "cursor-pointer rounded-lg border-2 px-2.5 py-1 font-sans text-plain-xs font-semibold transition-colors " +
                (tab === "all" ? "border-fg bg-surface text-fg" : "border-border bg-bg/60 text-muted hover:border-muted")
              }
            >
              전체 ({game.records.length})
            </button>
          </div>
        </div>

        {visibleRecords.length === 0 ? (
          <p className="py-4 text-center font-sans text-plain-sm text-muted">
            이번 판 모든 문제를 직접 맞혔어요! 대단해요!
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {visibleRecords.map((r) => {
              const solverName = r.solvedBy
                ? (names.get(r.solvedBy) ?? game.players.find((p) => p.id === r.solvedBy)?.nickname ?? "참가자")
                : null;
              return (
                <li
                  key={r.index}
                  data-testid="quiz-review-item"
                  className="flex flex-col gap-1 rounded-xl border-2 border-border bg-bg/60 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 font-hand text-xl leading-tight font-bold text-fg sm:text-2xl">
                      {r.word}
                      {r.hanja ? " " : null}
                      {r.hanja ? (
                        <span lang="zh-Hant" className="font-sans text-plain-sm font-semibold text-muted sm:text-plain-base">
                          ({r.hanja})
                        </span>
                      ) : null}
                    </span>
                    {solverName ? (
                      <span className="shrink-0 rounded-full border border-border bg-surface px-2 py-0.5 font-sans text-plain-xs font-medium text-fg">
                        {soloSummary ? "정답" : solverName}
                        {r.elapsedMs !== null ? " · " + formatElapsedSec(r.elapsedMs) : ""}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full border border-border bg-bg px-2 py-0.5 font-sans text-plain-xs font-medium text-muted">
                        시간 초과
                      </span>
                    )}
                  </div>
                  {r.eumhun && (
                    <p
                      data-testid="quiz-review-eumhun"
                      className="flex flex-wrap font-sans text-plain-xs leading-snug font-medium text-fg/80 sm:text-plain-sm"
                    >
                      {formatEumhunLine(r.eumhun)}
                    </p>
                  )}
                  <p className="font-sans text-plain-xs leading-snug text-muted sm:text-plain-sm">{r.meaning}</p>
                </li>
              );
            })}
          </ul>
        )}
      </SketchPanel>
    </div>
  );
}

/** 혼자 판 결과 요약: 맞힌 개수 제목 + 점수·노힌트·평균 시간 + 다시 도전/친구 초대/로비 */
function SoloSummaryPanel({
  room,
  game,
  code,
  summary,
  showMissedRematch,
  missedCount,
  asked,
}: {
  room: QuizRoom;
  game: QuizGame;
  code: string;
  summary: QuizSoloSummary;
  showMissedRematch: boolean;
  missedCount: number;
  asked: boolean;
}) {
  const player = game.players.find((p) => p.id === summary.playerId);
  const seatedNow = seatedQuizMembers(room.state).length;
  const stats = [
    { label: "점수", value: summary.score + "점" },
    { label: "노힌트 정답", value: summary.noHintCount + "개" },
    { label: "평균 정답 시간", value: summary.avgElapsedMs !== null ? formatElapsedSec(summary.avgElapsedMs) : "-" },
  ];

  return (
    <SketchPanel data-testid="quiz-solo-result" className="flex flex-col gap-4 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col items-center gap-1 text-center">
        {player && (
          <div className="w-14 lg:w-16">
            <KeycapCharacter
              state={summary.correct > 0 ? "win" : "idle"}
              character={player.character}
              name={characterById(player.character).label}
            />
          </div>
        )}
        <p className="text-xs text-muted">
          사자성어 단어 퀴즈전 · 혼자 하기{game.mode === "missed" ? " · 오답 복습" : ""}
        </p>
        <h2 data-testid="quiz-solo-headline" className={titleClass + " text-3xl lg:text-4xl"}>
          {quizSoloHeadline(summary)}
        </h2>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <SketchPanel key={s.label} tone="soft" className="flex flex-col items-center gap-0.5 px-1.5 py-2.5 text-center">
            <dt className="font-sans text-plain-xs text-muted">{s.label}</dt>
            <dd className="font-mono text-plain-base font-bold text-fg tabular-nums sm:text-plain-lg">{s.value}</dd>
          </SketchPanel>
        ))}
      </dl>

      <div className="flex flex-col gap-2 pt-1">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Keycap
            variant="primary"
            size="lg"
            data-testid="quiz-rematch-normal"
            disabled={room.isHost ? !room.canStart : asked}
            onClick={() => room.rematch("normal")}
            className="w-full"
          >
            {room.isHost ? quizSoloRematchLabel(seatedNow) : asked ? "방장에게 요청했어요" : "다시 하기 요청"}
          </Keycap>
          {showMissedRematch ? (
            <Keycap
              size="lg"
              data-testid="quiz-rematch-missed"
              disabled={!room.canStart}
              onClick={() => room.rematch("missed")}
              className="w-full"
            >
              못 맞힌 문제만 다시 풀기 ({missedCount})
            </Keycap>
          ) : (
            <CopyInviteButton code={code} count={room.questionCount} pack={room.pack} testId="quiz-invite-friend">
              친구 초대해서 대결하기
            </CopyInviteButton>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {showMissedRematch && (
            <CopyInviteButton code={code} count={room.questionCount} pack={room.pack} size="md" testId="quiz-invite-friend">
              친구 초대해서 대결하기
            </CopyInviteButton>
          )}
          <KeycapLink href="/" size="md" className={"w-full " + (showMissedRematch ? "" : "sm:col-span-2")}>
            로비로
          </KeycapLink>
        </div>
        {room.isHost && seatedNow >= 2 && (
          <p role="status" className="text-center text-sm text-muted">
            친구가 들어왔어요! 다음 판은 함께해요.
          </p>
        )}
        {room.isHost && seatedNow < 2 && room.state.rematchAskedBy.length > 0 && (
          <p role="status" className="text-center text-sm text-muted">
            친구가 한 판 더 하자고 해요!
          </p>
        )}
      </div>
    </SketchPanel>
  );
}
