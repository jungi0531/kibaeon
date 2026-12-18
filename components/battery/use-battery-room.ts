"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { RESPAWN_MS, dropLeavers, type BatteryGame } from "@/lib/battery/engine";
import { DEFAULT_BATTERY_WORD_PACKS, normalizeBatteryWordPacks, type BatteryWordPackId } from "@/lib/battery/words";
import type { IntentPayload } from "@/lib/battery/intent";
import type { BatteryClaimEvent, BatteryEvent } from "@/lib/battery/protocol";
import {
  acceptsSnapshot,
  batteryRoomReducer,
  batteryRoomStatus,
  buildBatteryStart,
  canStartBattery,
  claimFor,
  createBatteryRoomState,
  hostTick,
  isRoomHost,
  newMemberIds,
  pendingBatteryStart,
  resolveClaim,
  respawnStep,
  shouldAcceptRematch,
  stepBatteryStartResend,
  stepLeavers,
  type LeaverWatch,
  type PendingBatteryStart,
} from "@/lib/battery/room";
import type { CharacterId } from "@/lib/characters";
import type { Guest } from "@/lib/duel/identity";
import type { ConnectionStatus, LocalPresence } from "@/lib/realtime";
import { shouldRememberJoinedRoom, withNotFound } from "@/lib/realtime/admission";
import { joinBatteryChannel, type BatteryChannel } from "@/lib/realtime/battery";
import { isCreatedRoom, rememberCreatedRoom } from "@/lib/realtime/created-room-store";

const HOST_TICK_MS = 250;

/**
 * 배터리 방 연결 + 상태. 판정은 방장 클라이언트만 한다(lib/battery/engine.ts):
 * 참가자는 단어를 끝냈을 때만 claim 을 보내고, 방장은 도착 순서대로 판정해 state(또는 그 사람에게 stolen/late)를 보낸다.
 */
export function useBatteryRoom(code: string, guest: Guest, character: CharacterId, initialWordPacks: readonly BatteryWordPackId[] = DEFAULT_BATTERY_WORD_PACKS) {
  const me = guest.playerId;
  const [state, dispatch] = useReducer(batteryRoomReducer, me, createBatteryRoomState);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  /** 없는 방으로 판정된 방 코드(만든 방이 아닌데 아무도 없었다) */
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [rematchAsked, setRematchAsked] = useState<number | null>(null);
  const roomRef = useRef<BatteryChannel | null>(null);
  const metaRef = useRef<LocalPresence | null>(null);
  const characterRef = useRef(character);
  const initialPacks = normalizeBatteryWordPacks(initialWordPacks);
  const initialPacksRef = useRef(initialPacks);
  useEffect(() => {
    initialPacksRef.current = initialPacks;
  }, [initialPacks]);
  const stateRef = useRef(state);
  /** 지금까지 받은(또는 내가 만든) 가장 새 판 상태. 방장은 이걸 기준으로 도착 순서대로 판정한다 */
  const gameRef = useRef<BatteryGame | null>(null);
  const pendingStartRef = useRef<PendingBatteryStart | null>(null);
  /** 방장: 경기 중 presence 에서 사라진 참가자와 그 시각 */
  const leaverWatchRef = useRef<LeaverWatch | null>(null);
  /** 방장: 0.5초 리스폰 타이머들(나갈 때 모두 정리) */
  const respawnTimersRef = useRef<Set<number>>(new Set());
  /** 내 intent 순번. 새로고침해도 줄지 않게 시각 기준으로 단조 증가 */
  const intentSeqRef = useRef(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // 받은 판 상태는 리듀서가 (방장이 보낸 것인지) 검증한 뒤에만 gameRef 에 반영한다
  useEffect(() => {
    if (state.game && acceptsSnapshot(gameRef.current, state.game)) gameRef.current = state.game;
  }, [state.game]);

  /** 받은 이벤트를 상태에 반영 */
  const apply = useCallback((event: BatteryEvent) => {
    dispatch({ type: "event", event, now: Date.now() });
  }, []);

  /** 보내고 내 상태에도 바로 반영(broadcast 는 나에게 돌아오지 않는다). 내가 만든 판 상태는 gameRef 에도 바로 */
  const send = useCallback(
    (event: BatteryEvent) => {
      roomRef.current?.send(event);
      if ((event.type === "start" || event.type === "state") && acceptsSnapshot(gameRef.current, event.snapshot)) {
        gameRef.current = event.snapshot;
      }
      apply(event);
    },
    [apply],
  );

  const publish = useCallback(
    (game: BatteryGame) => send({ type: "state", playerId: me, game: game.game, sentAt: Date.now(), snapshot: game }),
    [send, me],
  );

  /** 방장: 줍기 뒤 0.5초가 지나면 빈 슬롯에 새 배터리. 콜백에서 판이 끝났거나 바뀌었으면 아무것도 보내지 않는다 */
  const scheduleRespawn = useCallback(
    (scheduledGame: number) => {
      const timers = respawnTimersRef.current;
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        const next = respawnStep(gameRef.current, scheduledGame, Date.now(), Math.random);
        if (next) publish(next);
      }, RESPAWN_MS);
      timers.add(timer);
    },
    [publish],
  );

  const startGame = useCallback(() => {
    const now = Date.now();
    const event = buildBatteryStart({ ...stateRef.current, game: gameRef.current }, now, Math.random, initialPacksRef.current);
    send(event);
    pendingStartRef.current = pendingBatteryStart(event, now);
  }, [send]);

  /** 방장: claim 하나 판정 */
  const judge = useCallback(
    (claim: BatteryClaimEvent) => {
      const game = gameRef.current;
      if (!game || game.hostId !== me) return;
      const r = resolveClaim(game, claim, Date.now(), Math.random);
      if (r.kind === "state") {
        publish(r.game);
        if (claim.kind === "floor" && r.game.endedAt === null) scheduleRespawn(r.game.game);
      } else if (r.kind === "stolen") {
        send({ type: "stolen", playerId: me, game: game.game, to: claim.playerId, byId: r.byId, word: claim.word });
      } else if (r.kind === "late") {
        send({ type: "late", playerId: me, game: game.game, to: claim.playerId, word: claim.word });
      }
    },
    [me, publish, send, scheduleRespawn],
  );

  // 입장 / 퇴장
  useEffect(() => {
    const meta: LocalPresence = { playerId: me, nickname: guest.nickname, ready: false, round: 0, character: characterRef.current };
    metaRef.current = meta;
    // 내가 "방 만들기"로 만든 방만 빈 방에 처음 들어가 열 수 있다. 그 밖엔 아무도 없으면 없는 방
    const room = joinBatteryChannel(code, meta, { allowCreate: isCreatedRoom("battery", code) });
    roomRef.current = room;
    const timers = respawnTimersRef.current;
    const offPresence = room.onPresence((members) => dispatch({ type: "presence", members, now: Date.now() }));
    const offStatus = room.onStatus((s) => (s === "not-found" ? setNotFoundCode(code) : setConnection(s)));
    return () => {
      offPresence();
      offStatus();
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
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

  const status = withNotFound(batteryRoomStatus(state), notFoundCode === code);
  // 정상 입장한 방은 이 탭에 기억: 혼자 남아 새로고침해도 없는 방으로 막히지 않는다
  useEffect(() => {
    if (shouldRememberJoinedRoom(status)) rememberCreatedRoom("battery", code);
  }, [status, code]);
  // 들어오자마자 방장에게 지금 상태를 물어본다(늦게 들어옴·재접속)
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
    if (fresh.some((id) => id !== me) && game && host) {
      roomRef.current?.send({ type: "state", playerId: me, game: game.game, sentAt: Date.now(), snapshot: game });
    }
  }, [state.members, host, me]);

  // 경기 중 오래 사라졌던 방장이 돌아오면 지금 상태를 한 번 다시 받는다
  const hostLeftRef = useRef<number | null>(null);
  useEffect(() => {
    const was = hostLeftRef.current;
    hostLeftRef.current = state.hostLeftGame;
    if (was !== null && state.hostLeftGame === null) {
      roomRef.current?.send({ type: "sync", playerId: me, game: gameRef.current?.game ?? 0 });
    }
  }, [state.hostLeftGame, me]);

  // 방장: 자연 방전·시간 제한·리스폰(타이머 보조)·나간 참가자 탈락 적용, start 다시 보내기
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
      if (game && game.hostId === me && game.endedAt === null) {
        const leave = stepLeavers({ ...stateRef.current, game }, leaverWatchRef.current, now);
        leaverWatchRef.current = leave.watch;
        const next = leave.leavers.length > 0 ? dropLeavers(game, leave.leavers, now) : hostTick(game, now, Math.random);
        if (next !== game) publish(next);
      }
      const step = stepBatteryStartResend({ ...stateRef.current, game: gameRef.current }, pendingStartRef.current, now);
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
      const event = claimFor({ ...stateRef.current, game }, word);
      if (!event) return;
      if (game.hostId === me) judge(event);
      else roomRef.current?.send(event);
    },
    [me, judge],
  );

  /**
   * 아레나 연출용 intent 를 모두에게 직접 보낸다(방장 중계 없음, 판정과 무관). 쓰로틀·중복 제거는 부르는 쪽(useIntentSender)이 한다.
   * 브로드캐스트는 나에게 돌아오지 않으므로 내 상태에는 넣지 않는다(내 캐릭터는 로컬 입력으로 움직인다)
   */
  const sendIntent = useCallback(
    (payload: IntentPayload) => {
      const game = gameRef.current;
      if (!game) return;
      const seq = Math.max(intentSeqRef.current + 1, Date.now());
      intentSeqRef.current = seq;
      roomRef.current?.send({ type: "intent", playerId: me, game: game.game, seq, target: payload.target, progress: payload.progress });
    },
    [me],
  );

  /** 바로 다시 하기: 방장은 바로 새 판, 참가자는 방장에게 요청(방장이 받아 바로 시작) */
  const rematch = useCallback(() => {
    const s = { ...stateRef.current, game: gameRef.current };
    if (canStartBattery(s)) {
      startGame();
      return;
    }
    const game = gameRef.current;
    if (!game) return;
    roomRef.current?.send({ type: "rematch", playerId: me, game: game.game });
    setRematchAsked(game.game);
  }, [me, startGame]);

  return { state, status, connection, isHost: host, canStart: canStartBattery(state), wordPacks: state.game?.wordPacks ?? initialPacks, start: startGame, claim, rematch, rematchAsked, sendIntent };
}

export type BatteryRoom = ReturnType<typeof useBatteryRoom>;
