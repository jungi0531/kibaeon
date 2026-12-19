"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { useTypingMode } from "@/components/duel/use-typing-mode";
import { Keycap } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { textFieldBase, titleClass } from "@/components/ui";
import { characterById } from "@/lib/characters";
import { disambiguateNicknames } from "@/lib/duel/nicknames";
import { hintTier } from "@/lib/quiz/chosung";
import { QUESTION_MS } from "@/lib/quiz/config";
import { canSkipReveal, isSoloQuizGame, revealSkipButtonLabel } from "@/lib/quiz/engine";
import { quizInputKey, quizInputMode, type QuizInputMode } from "@/lib/quiz/input";
import { isQuizSpectator } from "@/lib/quiz/room";
import {
  QUIZ_COPY_PROMPT,
  QUIZ_COPY_RETRY_HINT,
  QUIZ_SKIP_ENTER_HINT,
  QUIZ_SPECTATOR_NOTICE,
  formatElapsedSec,
  quizHintStatus,
  quizPlayerGridClass,
  quizSolvedLabel,
  quizTimeoutLabel,
} from "@/lib/quiz/view";
import { playQuizRevealSound, quizCountdownSnapshot } from "@/lib/sound";
import { useCountdownSound } from "@/components/use-countdown-sound";
import { RevealTiles } from "./reveal-tiles";
import { useQuizInput } from "./use-quiz-input";
import type { QuizRoom } from "./use-quiz-room";

/** 단어 퀴즈전 경기 화면 */
export function QuizPlay({ room, now }: { room: QuizRoom; now: number }) {
  useTypingMode(true);
  const reduced = useReducedMotion();
  const { state } = room;
  const game = state.game!;
  const names = disambiguateNicknames(game.players.map((p, i) => ({ playerId: p.id, nickname: p.nickname, joinedAt: i })));

  // 방장 시계 기준 현재 시각 추정
  const hostNow = now - state.clockOffset;
  const current = game.questions[game.questionIndex];
  const currentRecord =
    game.phase === "reveal" ? game.records.find((r) => r.index === current?.index) ?? null : null;

  const elapsedMs =
    game.phase === "question" ? Math.max(0, Math.min(QUESTION_MS, hostNow - game.questionStartedAt)) : QUESTION_MS;
  const remainingMs = Math.max(0, QUESTION_MS - elapsedMs);
  const remainingRatio = game.phase === "question" ? remainingMs / QUESTION_MS : 0;
  const tier = hintTier(elapsedMs);

  const countdownSec = Math.max(1, Math.ceil((game.startedAt - hostNow) / 1000));
  // 경기 시작 카운트다운 효과음: 화면 숫자와 같은 countdownSec, 판 구분은 게임 번호(문제 사이 reveal 에서는 울리지 않음)
  useCountdownSound(quizCountdownSnapshot({ game: game.game, phase: game.phase, seconds: countdownSec }));

  // 정답 공개 진입 시 4연음 '뜬-뜬-뜬-뜬!' 효과음 1회 재생
  const lastSoundKeyRef = useRef<string | null>(null);
  const revealKey =
    game.phase === "reveal" ? game.game + "-" + game.questionIndex + "-" + (currentRecord?.solvedBy ? "s" : "t") : null;
  useEffect(() => {
    if (!revealKey || lastSoundKeyRef.current === revealKey) return;
    lastSoundKeyRef.current = revealKey;
    playQuizRevealSound(currentRecord?.solvedBy ? "solved" : "timeout");
  }, [revealKey, currentRecord?.solvedBy]);

  const questionKey = game.game + "-" + game.questionIndex;
  const solo = isSoloQuizGame(game);
  const spectator = isQuizSpectator(state);
  const playerCols = quizPlayerGridClass(game.players.length);
  const inputMode: QuizInputMode = spectator ? "idle" : quizInputMode(game);
  const shownIndex = game.questionIndex;
  const { inputProps, submitFromButton, copyMissed } = useQuizInput({
    inputKey: quizInputKey(game),
    mode: inputMode,
    onSubmit: room.submitGuess,
    onSkip: () => room.skipReveal(shownIndex),
    onCopy: (text) => room.submitCopy(text, shownIndex),
  });
  const soloReveal = inputMode === "skip" || inputMode === "copy";

  return (
    <div data-testid="quiz-play" className="mx-auto flex w-full max-w-3xl flex-col gap-3 lg:gap-4">
      {/* 상단 진행 바 + 제한 시간 */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-sans text-plain-sm font-bold text-fg tabular-nums" data-testid="quiz-progress">
            {game.questionIndex + 1} / {game.totalQuestions}
            {game.mode === "missed" ? " · 오답 복습" : ""}
          </span>
          <div className="flex items-center gap-2">
            {game.phase === "question" && (
              <span
                data-testid="quiz-score-tier"
                data-score={tier.score}
                className={
                  "rounded-full border px-2 py-0.5 font-sans text-plain-xs font-semibold " +
                  (tier.kind === "none"
                    ? "border-fg bg-key-primary/80 text-key-primary-ink"
                    : tier.kind === "chosung"
                      ? "border-fg/70 bg-surface text-fg"
                      : "border-accent bg-accent/20 text-fg")
                }
              >{tier.label}</span>
            )}
            <span className="font-mono text-plain-sm font-semibold text-fg tabular-nums">
              {game.phase === "question" ? (remainingMs / 1000).toFixed(1) + "초" : game.phase === "reveal" ? "정답 공개" : "준비"}
            </span>
          </div>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-fg/40 bg-bg">
          <div
            className="h-full bg-accent transition-[width] duration-75"
            style={{ width: Math.round(remainingRatio * 100) + "%" }}
          />
        </div>
      </div>

      {/* 참가자 스트립 + 실시간 오답 말풍선 + 정답자 점프/+점수 플로팅 */}
      <ul className={"grid gap-2 lg:gap-3 " + playerCols}>
        {game.players.map((p) => {
          const isMe = p.id === state.meId;
          const bubble = state.bubbles[p.id];
          const justSolved = game.phase === "reveal" && currentRecord?.solvedBy === p.id;
          const displayName = names.get(p.id) ?? p.nickname;
          return (
            <SketchPanel
              as="li"
              key={p.id}
              tone="soft"
              data-testid={"quiz-player-" + p.id}
              className={
                "relative flex flex-col items-center gap-1 px-2 pt-7 pb-2 text-center lg:pt-8 lg:pb-3 " +
                (justSolved ? "border-fg bg-surface" : isMe ? "border-fg/70" : "") +
                (p.left ? " opacity-50" : "")
              }
            >
              {/* 말풍선 / +점수 플로팅 영역 */}
              <div className="pointer-events-none absolute top-1 right-1 left-1 flex justify-center">
                <AnimatePresence mode="popLayout">
                  {justSolved && currentRecord ? (
                    <motion.span
                      key={"pts-" + questionKey + "-" + p.id}
                      initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 8, scale: 0.8 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="rounded-full border-2 border-fg bg-key-primary px-2 py-0.5 font-sans text-plain-xs font-bold text-key-primary-ink shadow-[0_2px_0_var(--color-fg)]"
                    >
                      +{currentRecord.points}점!
                    </motion.span>
                  ) : bubble ? (
                    <motion.div
                      key={"bubble-" + bubble.seq}
                      data-testid="quiz-bubble"
                      data-player={p.id}
                      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.95 }}
                      transition={{ duration: 0.14 }}
                      className="relative max-w-full truncate rounded-xl border-2 border-fg/70 bg-surface px-2 py-0.5 font-sans text-plain-xs font-medium text-fg shadow-[0_2px_0_var(--color-border)]"
                    >
                      {bubble.text}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>

              <div className="w-11 sm:w-12 lg:w-14">
                <KeycapCharacter
                  state={justSolved ? "win" : "idle"}
                  character={p.character}
                  name={characterById(p.character).label}
                />
              </div>

              <div className="flex w-full min-w-0 items-center justify-center gap-1.5">
                <PlayerName name={displayName} isMe={isMe} className="truncate font-sans text-plain-xs font-semibold sm:text-plain-sm" />
                <span
                  data-testid={"quiz-score-" + p.id}
                  className="shrink-0 rounded-md bg-bg px-1.5 py-0.5 font-mono text-plain-xs font-bold text-fg tabular-nums"
                >
                  {p.score}점
                </span>
              </div>
            </SketchPanel>
          );
        })}
      </ul>

      {/* 중앙 문제 & 4글자 키캡 타일 카드 */}
      <SketchPanel className="flex min-h-[15.5rem] flex-col items-center justify-between gap-4 px-4 py-5 text-center sm:min-h-[17rem] sm:px-6 lg:min-h-[19rem] lg:px-8 lg:py-7">
        {game.phase === "countdown" ? (
          <div className="my-auto flex flex-col items-center gap-2">
            <p className="text-sm text-muted">뜻을 보고 사자성어를 맞혀요!</p>
            <p className={titleClass + " text-6xl tabular-nums lg:text-7xl"} data-testid="quiz-countdown">
              {countdownSec}
            </p>
          </div>
        ) : current ? (
          <>
            <p
              data-testid="quiz-meaning"
              className="max-w-xl font-sans text-plain-base leading-relaxed font-semibold text-fg sm:text-plain-lg lg:text-plain-xl"
            >
              “{current.meaning}”
            </p>

            <RevealTiles
              word={current.word}
              hanja={current.hanja}
              eumhun={current.eumhun}
              questionKey={questionKey}
              phase={game.phase === "reveal" ? "reveal" : "question"}
              elapsedMs={elapsedMs}
              solved={Boolean(currentRecord?.solvedBy)}
            />

            {/* 고정 높이 상태 줄: 레이아웃 점프 방지 */}
            <div className="flex min-h-7 items-center justify-center" data-testid="quiz-reveal">
              {game.phase === "reveal" && currentRecord ? (
                currentRecord.solvedBy ? (
                  <p className="font-sans text-plain-sm font-semibold text-fg sm:text-plain-base">
                    {quizSolvedLabel(
                      names.get(currentRecord.solvedBy) ??
                        game.players.find((p) => p.id === currentRecord.solvedBy)?.nickname ??
                        "참가자",
                      solo,
                    )}{" "}
                    · {formatElapsedSec(currentRecord.elapsedMs ?? 0)} ·{" "}
                    <span className="rounded bg-key-primary px-1.5 py-0.5 text-key-primary-ink">
                      +{currentRecord.points}점
                    </span>
                  </p>
                ) : (
                  <p className="font-sans text-plain-sm font-medium text-muted sm:text-plain-base">
                    {quizTimeoutLabel(solo)}
                  </p>
                )
              ) : (
                <p className="font-sans text-plain-xs text-muted sm:text-plain-sm">{quizHintStatus(elapsedMs)}</p>
              )}
            </div>

            {/* 혼자 판 정답 공개: 직접 넘기기 / 시간 초과 뒤 정답 따라 치기 */}
            {soloReveal && (
              <div data-testid="quiz-solo-reveal" className="flex flex-col items-center gap-2">
                {inputMode === "copy" ? (
                  <p
                    role="status"
                    data-testid="quiz-copy-prompt"
                    className="font-sans text-plain-sm font-semibold text-fg sm:text-plain-base"
                  >
                    {copyMissed ? QUIZ_COPY_RETRY_HINT : QUIZ_COPY_PROMPT}
                  </p>
                ) : (
                  <p className="hidden font-sans text-plain-xs text-muted lg:block">{QUIZ_SKIP_ENTER_HINT}</p>
                )}
                <RevealSkipButton
                  label={revealSkipButtonLabel(game)}
                  locked={!canSkipReveal(game, hostNow)}
                  onSkip={() => room.skipReveal(shownIndex)}
                />
              </div>
            )}
          </>
        ) : null}
      </SketchPanel>

      {/* 늦게 들어온 관전자: 방장이 로스터 밖 답을 무시하므로 입력창 대신 안내 */}
      {spectator ? (
        <p
          role="status"
          data-testid="quiz-spectator"
          className="rounded-xl border-2 border-dashed border-border bg-bg/60 px-3 py-3 text-center font-sans text-plain-sm text-muted"
        >
          {QUIZ_SPECTATOR_NOTICE}
        </p>
      ) : (
        // 하단 입력창: reveal 중에도 절대 disabled 하지 않음(모바일 키보드 유지)
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitFromButton();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            {...inputProps}
            maxLength={20}
            aria-label="사자성어 입력"
            data-testid="quiz-input"
            placeholder={inputPlaceholder(inputMode, game.phase)}
            className={textFieldBase + " min-w-0 flex-1 font-sans text-plain-base sm:text-plain-lg"}
          />
          <QuizSubmitButton />
        </form>
      )}
    </div>
  );
}

function inputPlaceholder(mode: QuizInputMode, phase: string): string {
  if (mode === "answer") return "사자성어 4글자 입력 후 Enter";
  if (mode === "copy") return "정답을 따라 치고 Enter";
  if (mode === "skip") return "빈 칸에서 Enter 누르면 다음";
  return phase === "countdown" ? "곧 시작해요…" : "다음 문제 준비 중…";
}

/** 누를 때 기본 동작(포커스 이동)을 막아 입력창 포커스·모바일 가상 키보드를 지킨다 */
const keepInputFocus = (e: { preventDefault: () => void }) => e.preventDefault();

/** 입력 폼 제출 키캡. 탭해도 입력창 포커스를 지켜 모바일 가상 키보드가 닫히지 않게 한다 */
export function QuizSubmitButton() {
  return (
    <Keycap
      type="submit"
      variant="primary"
      size="md"
      data-testid="quiz-submit"
      onPointerDown={keepInputFocus}
      onMouseDown={keepInputFocus}
      className="shrink-0 px-4 sm:px-6"
    >
      제출
    </Keycap>
  );
}

/**
 * 혼자 판 정답 공개 넘기기 버튼(다음 / 그냥 넘어가기 / 결과 보기).
 * 0.5초 잠금 중에는 aria-disabled 로만 표시하고(진짜 disabled 는 포커스 흐름을 바꾸지 않게 피한다),
 * 실제 판정은 엔진(advanceReveal)이 한 번 더 한다.
 */
export function RevealSkipButton({ label, locked, onSkip }: { label: string; locked: boolean; onSkip: () => void }) {
  return (
    <button
      type="button"
      data-testid="quiz-reveal-skip"
      aria-disabled={locked}
      onPointerDown={keepInputFocus}
      onMouseDown={keepInputFocus}
      onClick={() => {
        if (!locked) onSkip();
      }}
      className={
        "cursor-pointer rounded-lg border-2 border-fg/70 bg-surface px-4 py-1.5 font-sans text-plain-sm font-semibold text-fg shadow-[0_2px_0_var(--color-fg)] transition-[transform,opacity] select-none active:translate-y-0.5 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg " +
        (locked ? "opacity-50" : "")
      }
    >
      {label}
    </button>
  );
}
