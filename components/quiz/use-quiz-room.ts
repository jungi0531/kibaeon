"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useCharacter } from "@/components/use-character";
import type { Guest } from "@/lib/duel/identity";
import { DEFAULT_QUIZ_COUNT, type QuizQuestionCount } from "@/lib/quiz/config";
import {
  advanceQuizGame,
  dropQuizLeavers,
  nextTransitionDelayMs,
  submitAnswer,
  type QuizGame,
  type QuizMode,
} from "@/lib/quiz/engine";
import type { QuizEvent, QuizGuessEvent, QuizStartEvent } from "@/lib/quiz/protocol";
import {
  QUIZ_START_RESEND_INTERVAL_MS,
  QUIZ_START_RESEND_MAX,
  buildQuizStart,
  canStartQuiz,
  createQuizRoomState,
  isQuizRoomHost,
  quizRoomPhase,
  quizRoomReducer,
  quizRoomStatus,
  shouldAcceptWrongGuess,
  stepQuizLeavers,
  type QuizLeaverWatch,
  type QuizRoomPhase,
  type QuizRoomState,
  type QuizRoomStatus,
} from "@/lib/quiz/room";
import { joinQuizChannel, type QuizChannel } from "@/lib/realtime/quiz";
import type { ConnectionStatus, LocalPresence } from "@/lib/realtime/types";

export interface QuizRoom {
  state: QuizRoomState;
  status: QuizRoomStatus;
  phase: QuizRoomPhase;
  connection: ConnectionStatus;
  isHost: boolean;
  canStart: boolean;
  questionCount: QuizQuestionCount;
  setQuestionCount: (count: QuizQuestionCount) => void;
  startGame: (mode?: QuizMode) => void;
  submitGuess: (text: string) => void;
  rematch: (mode?: QuizMode) => void;
}

export function useQuizRoom(
  code: string,
  guest: Guest,
  initialCount: QuizQuestionCount = DEFAULT_QUIZ_COUNT,
): QuizRoom {
  const me = guest.playerId;
  const character = useCharacter();
  const [state, dispatch] = useReducer(quizRoomReducer, me, createQuizRoomState);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [questionCount, setQuestionCount] = useState<QuizQuestionCount>(initialCount);

  const stateRef = useRef(state);
  const gameRef = useRef<QuizGame | null>(state.game);
  const countRef = useRef<QuizQuestionCount>(questionCount);
  const roomRef = useRef<QuizChannel | null>(null);
  const metaRef = useRef<LocalPresence | null>(null);
  const characterRef = useRef(character);

  useEffect(() => {
    stateRef.current = state;
    if (state.game && (!gameRef.current || state.game.game > gameRef.current.game || (state.game.game === gameRef.current.game && state.game.version >= gameRef.current.version))) {
      gameRef.current = state.game;
    }
  }, [state]);

  useEffect(() => {
    countRef.current = questionCount;
  }, [questionCount]);

  useEffect(() => {
    characterRef.current = character;
  }, [character]);
  const wrongTrackerRef = useRef(new Map<string, { text: string; at: number }>());
  const pendingStartRef = useRef<{ event: QuizStartEvent; sent: number; lastAt: number } | null>(null);
  const leaverWatchRef = useRef<QuizLeaverWatch | null>(null);

  const send = useCallback((event: QuizEvent) => {
    roomRef.current?.send(event);
    dispatch({ type: "event", event, now: Date.now() });
  }, []);

  const publish = useCallback(
    (next: QuizGame) => {
      gameRef.current = next;
      send({ type: "state", playerId: me, game: next });
    },
    [me, send],
  );

  const startGame = useCallback(
    (mode: QuizMode = "normal") => {
      const now = Date.now();
      const event = buildQuizStart({ ...stateRef.current, game: gameRef.current }, now, countRef.current, mode);
      if (!event) return;
      wrongTrackerRef.current.clear();
      gameRef.current = event.game;
      send(event);
      pendingStartRef.current = { event, sent: 1, lastAt: now };
    },
    [send],
  );

  const judgeGuess = useCallback(
    (guess: QuizGuessEvent) => {
      const game = gameRef.current;
      if (!game || game.hostId !== me || game.game !== guess.game) return;
      const now = Date.now();
      const res = submitAnswer(game, { playerId: guess.playerId, questionIndex: guess.questionIndex, text: guess.text }, now);
      if (res.kind === "correct") {
        wrongTrackerRef.current.clear();
        publish(res.game);
      } else if (res.kind === "wrong") {
        gameRef.current = res.game;
        if (shouldAcceptWrongGuess(wrongTrackerRef.current, guess.playerId, res.displayText, now)) {
          send({
            type: "wrong",
            playerId: me,
            game: game.game,
            questionIndex: game.questionIndex,
            byId: guess.playerId,
            text: res.displayText,
            at: now,
          });
        }
      }
    },
    [me, publish, send],
  );

  const submitGuess = useCallback(
    (text: string) => {
      const game = gameRef.current;
      if (!game || game.phase !== "question") return;
      const event: QuizGuessEvent = {
        type: "guess",
        playerId: me,
        game: game.game,
        questionIndex: game.questionIndex,
        text,
      };
      if (game.hostId === me) {
        judgeGuess(event);
      } else {
        roomRef.current?.send(event);
      }
    },
    [me, judgeGuess],
  );

  const rematch = useCallback(
    (mode: QuizMode = "normal") => {
      const s = stateRef.current;
      if (isQuizRoomHost(s)) {
        startGame(mode);
      } else if (s.game) {
        send({ type: "rematch", playerId: me, game: s.game.game, mode });
      }
    },
    [me, send, startGame],
  );

  useEffect(() => {
    const meta: LocalPresence = {
      playerId: me,
      nickname: guest.nickname,
      ready: false,
      round: 0,
      character: characterRef.current,
    };
    metaRef.current = meta;
    const room = joinQuizChannel(code, meta);
    roomRef.current = room;
    const offPresence = room.onPresence((members) => dispatch({ type: "presence", members, now: Date.now() }));
    const offStatus = room.onStatus(setConnection);
    const offEvent = room.onEvent((event) => {
      if (event.type === "guess") {
        judgeGuess(event);
        return;
      }
      if (event.type === "sync") {
        const g = gameRef.current;
        if (g && g.hostId === me) {
          room.send({ type: "state", playerId: me, game: g });
        }
        return;
      }
      dispatch({ type: "event", event, now: Date.now() });
    });

    const syncTimer = window.setTimeout(() => {
      if (!gameRef.current) room.send({ type: "sync", playerId: me });
    }, 400);

    return () => {
      window.clearTimeout(syncTimer);
      offPresence();
      offStatus();
      offEvent();
      roomRef.current = null;
      pendingStartRef.current = null;
      leaverWatchRef.current = null;
      void room.leave();
    };
  }, [code, guest.nickname, me, judgeGuess]);

  useEffect(() => {
    if (!metaRef.current || !roomRef.current) return;
    if (metaRef.current.character === character) return;
    const next = { ...metaRef.current, character };
    metaRef.current = next;
    roomRef.current.updatePresence(next);
  }, [character]);

  const gameVersion = state.game ? state.game.game + ":" + state.game.version + ":" + state.game.phase : "none";
  useEffect(() => {
    const game = gameRef.current;
    if (!game || game.hostId !== me || game.phase === "finished") return;
    const delay = nextTransitionDelayMs(game, Date.now());
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      const cur = gameRef.current;
      if (!cur || cur.hostId !== me) return;
      const advanced = advanceQuizGame(cur, Date.now());
      if (advanced !== cur) {
        if (advanced.questionIndex !== cur.questionIndex) wrongTrackerRef.current.clear();
        publish(advanced);
      }
    }, delay + 15);
    return () => window.clearTimeout(timer);
  }, [gameVersion, me, publish]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      dispatch({ type: "tick", now });

      const pending = pendingStartRef.current;
      if (pending && roomRef.current) {
        const cur = gameRef.current;
        if (!cur || cur.game !== pending.event.game.game || cur.phase !== "countdown" || pending.sent >= QUIZ_START_RESEND_MAX) {
          pendingStartRef.current = null;
        } else if (now - pending.lastAt >= QUIZ_START_RESEND_INTERVAL_MS) {
          roomRef.current.send(pending.event);
          pending.sent += 1;
          pending.lastAt = now;
        }
      }

      const cur = gameRef.current;
      if (cur && cur.hostId === me && cur.phase !== "finished") {
        const step = stepQuizLeavers(leaverWatchRef.current, cur, stateRef.current.members, now);
        leaverWatchRef.current = step.watch;
        if (step.drop.size > 0) {
          const dropped = dropQuizLeavers(cur, step.drop, now);
          if (dropped !== cur) publish(dropped);
        }
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [me, publish]);

  return {
    state,
    status: quizRoomStatus(state),
    phase: quizRoomPhase(state),
    connection,
    isHost: isQuizRoomHost(state),
    canStart: canStartQuiz(state),
    questionCount,
    setQuestionCount,
    startGame,
    submitGuess,
    rematch,
  };
}
