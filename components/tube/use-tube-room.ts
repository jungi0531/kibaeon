"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { CharacterId } from "@/lib/characters";
import type { Guest } from "@/lib/duel/identity";
import type { ConnectionStatus, LocalPresence } from "@/lib/realtime";
import { joinTubeChannel, type TubeChannel } from "@/lib/realtime/tube";
import { advanceGame, dropLeavers, type TubeGame } from "@/lib/tube/engine";
import type { TubeEvent } from "@/lib/tube/protocol";
import {
  acceptsSnapshot,
  buildTubeStart,
  canStartTube,
  createTubeRoomState,
  isRoomHost,
  newMemberIds,
  pendingTubeStart,
  resolveClaim,
  shouldAcceptRematch,
  stepLeavers,
  stepTubeStartResend,
  tubeRoomReducer,
  tubeRoomStatus,
  type LeaverWatch,
  type PendingTubeStart,
} from "@/lib/tube/room";

const HOST_TICK_MS = 250;

/**
 * 튜브 방 연결 + 상태. 판정은 방장 클라이언트만 한다(lib/tube/engine.ts):
 * 참가자는 단어를 끝냈을 때만 claim 을 보내고, 방장은 도착 순서대로 판정해 state(또는 그 사람에게 late)를 보낸다.
 */
export function useTubeRoom(code: string, guest: Guest, character: CharacterId) {
  const me = guest.playerId;
  const [state, dispatch] = useReducer(tubeRoomReducer, me, createTubeRoomState);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [rematchAsked, setRematchAsked] = useState<number | null>(null);
  const roomRef = useRef<TubeChannel | null>(null);
  const metaRef = useRef<LocalPresence | null>(null);
  const characterRef = useRef(character);
  const stateRef = useRef(state);
  /** 지금까지 받은(또는 내가 만든) 가장 새 판 상태. 방장은 이걸 기준으로 도착 순서대로 판정한다 */
  const gameRef = useRef<TubeGame | null>(null);
  const pendingStartRef = useRef<PendingTubeStart | null>(null);
  /** 방장: 경기 중 presence 에서 사라진 참가자와 그 시각 */
  const leaverWatchRef = useRef<LeaverWatch | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // 받은 판 상태는 리듀서가 (방장이 보낸 것인지) 검증한 뒤에만 gameRef 에 반영한다
  useEffect(() => {
    if (state.game && acceptsSnapshot(gameRef.current, state.game)) gameRef.current = state.game;
  }, [state.game]);

  /** 받은 이벤트를 상태에 반영 */
  const apply = useCallback((event: TubeEvent) => {
    dispatch({ type: "event", event, now: Date.now() });
  }, []);

  /** 보내고 내 상태에도 바로 반영(broadcast 는 나에게 돌아오지 않는다). 내가 만든 판 상태는 gameRef 에도 바로 */
  const send = useCallback(
    (event: TubeEvent) => {
      roomRef.current?.send(event);
      if ((event.type === "start" || event.type === "state") && acceptsSnapshot(gameRef.current, event.snapshot)) {
        gameRef.current = event.snapshot;
      }
      apply(event);
    },
    [apply],
  );

  const publish = useCallback(
    (game: TubeGame) => send({ type: "state", playerId: me, game: game.game, sentAt: Date.now(), snapshot: game }),
    [send, me],
  );

  const startGame = useCallback(() => {
    const now = Date.now();
    const event = buildTubeStart({ ...stateRef.current, game: gameRef.current }, now, Math.random);
    send(event);
    pendingStartRef.current = pendingTubeStart(event, now);
  }, [send]);

  /** 방장: claim 하나 판정 */
  const judge = useCallback(
    (claim: { playerId: string; game: number; word: string }) => {
      const game = gameRef.current;
      if (!game || game.hostId !== me) return;
      const r = resolveClaim(game, claim, Date.now(), Math.random);
      if (r.kind === "state") publish(r.game);
      else if (r.kind === "late") send({ type: "late", playerId: me, game: game.game, to: claim.playerId, word: claim.word });
    },
    [me, publish, send],
  );

  // 입장 / 퇴장
  useEffect(() => {
    const meta: LocalPresence = { playerId: me, nickname: guest.nickname, ready: false, round: 0, character: characterRef.current };
    metaRef.current = meta;
    const room = joinTubeChannel(code, meta);
    roomRef.current = room;
    const offPresence = room.onPresence((members) => dispatch({ type: "presence", members, now: Date.now() }));
    const offStatus = room.onStatus(setConnection);
    return () => {
      offPresence();
      offStatus();
      roomRef.current = null;
      gameRef.current = null;
      pendingStartRef.current = null;
      leaverWatchRef.current = null;
      void room.leave();
    };
  }, [code, me, guest.nickname]);

  // 받은 이벤트: 방장 일(claim·sync·rematch)은 여기서, 나머지는 리듀서로
  useEffect(() => {
    const room = roomRef.current;
    if (!room) return;
    return room.onEvent((event) => {
      if (event.type === "claim") judge(event);
      else if (event.type === "sync") {
        const game = gameRef.current;
        if (game && isRoomHost(stateRef.current)) publish(game);
      } else if (event.type === "rematch") {
        if (shouldAcceptRematch({ ...stateRef.current, game: gameRef.current }, event)) startGame();
      } else apply(event);
    });
  }, [code, me, guest.nickname, judge, publish, startGame, apply]);

  // presence 에 내 판 번호·캐릭터(방장은 판 번호로 start 를 받았는지 안다)
  const gameNo = state.game?.game ?? 0;
  useEffect(() => {
    characterRef.current = character;
    const meta = metaRef.current;
    if (!meta || (meta.round === gameNo && meta.character === character)) return;
    const next = { ...meta, round: gameNo, character };
    metaRef.current = next;
    roomRef.current?.updatePresence(next);
  }, [gameNo, character]);

  // 들어오자마자 방장에게 지금 상태를 물어본다(늦게 들어옴·재접속)
  const status = tubeRoomStatus(state);
  const host = isRoomHost(state);
  useEffect(() => {
    if (status !== "joined" || host) return;
    roomRef.current?.send({ type: "sync", playerId: me, game: gameRef.current?.game ?? 0 });
  }, [status, host, me]);

  // 방장: 새로 들어온 사람에게 지금 상태를 보낸다(버전은 그대로라 기존 사람은 무시)
  const memberIds = useRef<string[]>([]);
  useEffect(() => {
    const fresh = newMemberIds(memberIds.current, state.members);
    memberIds.current = state.members.map((m) => m.playerId);
    const game = gameRef.current;
    if (fresh.some((id) => id !== me) && game && host) roomRef.current?.send({ type: "state", playerId: me, game: game.game, sentAt: Date.now(), snapshot: game });
  }, [state.members, host, me]);

  // 경기 중 오래 사라졌던 방장이 돌아오면 지금 상태를 다시 받는다
  const hostLeftRef = useRef<number | null>(null);
  useEffect(() => {
    const was = hostLeftRef.current;
    hostLeftRef.current = state.hostLeftGame;
    if (was !== null && state.hostLeftGame === null) {
      roomRef.current?.send({ type: "sync", playerId: me, game: gameRef.current?.game ?? 0 });
    }
  }, [state.hostLeftGame, me]);

  // 방장: 자연 침몰·시간 제한·나간 참가자 탈락 적용, start 다시 보내기
  const hostingActive = state.game !== null && state.game.hostId === me && state.game.endedAt === null;
  useEffect(() => {
    if (!hostingActive) {
      pendingStartRef.current = null;
      leaverWatchRef.current = null;
      return;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      const game = gameRef.current;
      if (game && game.hostId === me) {
        const leave = stepLeavers({ ...stateRef.current, game }, leaverWatchRef.current, now);
        leaverWatchRef.current = leave.watch;
        const next = leave.leavers.length > 0 ? dropLeavers(game, leave.leavers, now) : advanceGame(game, now);
        if (next !== game) publish(next);
      }
      const step = stepTubeStartResend({ ...stateRef.current, game: gameRef.current }, pendingStartRef.current, now);
      pendingStartRef.current = step.pending;
      if (step.send && step.pending) roomRef.current?.send(step.pending.event);
    }, HOST_TICK_MS);
    return () => window.clearInterval(timer);
  }, [hostingActive, me, publish]);

  // 경기 중: 방장이 사라졌는지 살핀다
  const watching = state.game !== null && state.game.endedAt === null && state.game.hostId !== me;
  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(() => dispatch({ type: "tick", now: Date.now() }), 500);
    return () => window.clearInterval(timer);
  }, [watching]);

  // 5번째 입장자는 바로 나간다
  useEffect(() => {
    if (status === "full") void roomRef.current?.leave();
  }, [status]);

  /** 단어를 끝냈어요: 방장이면 바로 판정, 아니면 방장에게 claim */
  const claim = useCallback(
    (word: string) => {
      const game = gameRef.current;
      if (!game) return;
      const event = { playerId: me, game: game.game, word };
      if (game.hostId === me) judge(event);
      else roomRef.current?.send({ type: "claim", ...event });
    },
    [me, judge],
  );

  /** 바로 다시 하기: 방장은 바로 새 판, 참가자는 방장에게 요청 */
  const rematch = useCallback(() => {
    const s = { ...stateRef.current, game: gameRef.current };
    if (canStartTube(s)) {
      startGame();
      return;
    }
    const game = gameRef.current;
    if (!game) return;
    roomRef.current?.send({ type: "rematch", playerId: me, game: game.game });
    setRematchAsked(game.game);
  }, [me, startGame]);

  return { state, status, connection, isHost: host, canStart: canStartTube(state), start: startGame, claim, rematch, rematchAsked };
}

export type TubeRoom = ReturnType<typeof useTubeRoom>;
