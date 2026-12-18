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
  latestQuizGame,
  newQuizMemberIds,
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
import { shouldRememberJoinedRoom, withNotFound, type RoomEntryStatus } from "@/lib/realtime/admission";
import { isCreatedRoom, rememberCreatedRoom } from "@/lib/realtime/created-room-store";
import { joinQuizChannel, type QuizChannel } from "@/lib/realtime/quiz";
import type { ConnectionStatus, LocalPresence } from "@/lib/realtime/types";

export interface QuizRoom {
  state: QuizRoomState;
  status: RoomEntryStatus<QuizRoomStatus>;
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
  /** 없는 방으로 판정된 방 코드(만든 방이 아닌데 아무도 없었다) */
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [localCount, setQuestionCount] = useState<QuizQuestionCount>(initialCount);
  const host = isQuizRoomHost(state);
  // 비방장은 방장이 알려 준 문제 수를 보여준다(받기 전엔 초대 링크의 ?count=)
  const questionCount = host ? localCount : (state.hostCount ?? localCount);

  const stateRef = useRef(state);
  const gameRef = useRef<QuizGame | null>(state.game);
  const countRef = useRef<QuizQuestionCount>(questionCount);
  const roomRef = useRef<QuizChannel | null>(null);
  const metaRef = useRef<LocalPresence | null>(null);
  const characterRef = useRef(character);

  useEffect(() => {
    stateRef.current = state;
    // 같은 버전이면 ref 를 지킨다(방장 ref 에만 쌓인 오답 wrongCount 가 덮이지 않게)
    gameRef.current = latestQuizGame(gameRef.current, state.game);
  }, [state]);

  useEffect(() => {
    countRef.current = localCount;
  }, [localCount]);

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
      send({ type: "state", playerId: me, game: next, sentAt: Date.now() });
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
    // 내가 "방 만들기"로 만든 방만 빈 방에 처음 들어가 열 수 있다. 그 밖엔 아무도 없으면 없는 방
    const room = joinQuizChannel(code, meta, { allowCreate: isCreatedRoom("quiz", code) });
    roomRef.current = room;
    const offPresence = room.onPresence((members) => dispatch({ type: "presence", members, now: Date.now() }));
    const offStatus = room.onStatus((s) => (s === "not-found" ? setNotFoundCode(code) : setConnection(s)));
    const offEvent = room.onEvent((event) => {
      if (event.type === "guess") {
        judgeGuess(event);
        return;
      }
      if (event.type === "sync") {
        // 버전이 그대로라 이미 받은 사람은 무시하고, 늦게 온 사람·재접속한 사람만 받는다
        if (isQuizRoomHost(stateRef.current)) {
          room.send({ type: "settings", playerId: me, count: countRef.current });
        }
        const g = gameRef.current;
        if (g && g.hostId === me) {
          room.send({ type: "state", playerId: me, game: g, sentAt: Date.now() });
        }
        return;
      }
      dispatch({ type: "event", event, now: Date.now() });
    });

    return () => {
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

  const status = withNotFound(quizRoomStatus(state), notFoundCode === code);
  // 정상 입장한 방은 이 탭에 기억: 혼자 남아 새로고침해도 없는 방으로 막히지 않는다
  useEffect(() => {
    if (shouldRememberJoinedRoom(status)) rememberCreatedRoom("quiz", code);
  }, [status, code]);
  // 들어오자마자(구독·입장 완료) 그리고 재접속할 때마다 방장에게 지금 상태를 물어본다
  useEffect(() => {
    if (status !== "joined" || connection !== "connected" || host) return;
    roomRef.current?.send({ type: "sync", playerId: me });
  }, [status, connection, host, me]);

  // 방장: 새로 들어온 사람에게 문제 수와 지금 상태를 보낸다(버전 그대로라 기존 사람은 무시)
  const memberIdsRef = useRef<string[]>([]);
  useEffect(() => {
    const fresh = newQuizMemberIds(memberIdsRef.current, state.members);
    memberIdsRef.current = state.members.map((m) => m.playerId);
    if (!host || !fresh.some((id) => id !== me)) return;
    const room = roomRef.current;
    if (!room) return;
    room.send({ type: "settings", playerId: me, count: countRef.current });
    const g = gameRef.current;
    if (g && g.hostId === me) room.send({ type: "state", playerId: me, game: g, sentAt: Date.now() });
  }, [state.members, host, me]);

  // 방장: 대기실에서 문제 수를 바꾸면 모두에게 알린다
  useEffect(() => {
    if (!host || status !== "joined") return;
    roomRef.current?.send({ type: "settings", playerId: me, count: localCount });
  }, [host, status, localCount, me]);

  // 경기 중 오래 사라졌던 방장이 돌아오면 지금 상태를 한 번 다시 받는다
  const hostLeftRef = useRef<number | null>(null);
  useEffect(() => {
    const was = hostLeftRef.current;
    hostLeftRef.current = state.hostLeftGame;
    if (was !== null && state.hostLeftGame === null) roomRef.current?.send({ type: "sync", playerId: me });
  }, [state.hostLeftGame, me]);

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
          // 다시 보낼 때 sentAt 을 지금으로: 늦게 받은 사람의 시계 오프셋이 재전송 지연만큼 어긋나지 않게
          roomRef.current.send({ ...pending.event, sentAt: now });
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
    status,
    phase: quizRoomPhase(state),
    connection,
    isHost: host,
    canStart: canStartQuiz(state),
    questionCount,
    setQuestionCount,
    startGame,
    submitGuess,
    rematch,
  };
}
