"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Guest } from "@/lib/duel/identity";
import type { CharacterId } from "@/lib/characters";
import { createDuelState, duelReducer, hostStartDelay, hostStartRound, roomStatus } from "@/lib/duel/machine";
import type { DuelEvent } from "@/lib/duel/protocol";
import type { AuthState } from "@/lib/auth/state";
import { recordMatchResult } from "@/lib/duel/records";
import type { Slip } from "@/lib/duel/slips";
import { pendingStartOf, stepStartResend, type PendingStart } from "@/lib/duel/start-resend";
import { buildStartEvent, lastRound, mySlipEvent, sentencesToAvoid } from "@/lib/duel/view";
import { saveRecord } from "@/lib/records/api";
import { duelRowToSave } from "@/lib/records/rows";
import { getRealtimeAdapter, type ConnectionStatus, type LocalPresence, type RealtimeRoom } from "@/lib/realtime";
import { shouldRememberJoinedRoom, withNotFound } from "@/lib/realtime/admission";
import { isCreatedRoom, rememberCreatedRoom } from "@/lib/realtime/created-room-store";

/** 실시간 방 연결 + 대결 상태 머신 */
export function useDuelRoom(code: string, guest: Guest, auth: AuthState, character: CharacterId) {
  const [state, dispatch] = useReducer(duelReducer, guest.playerId, createDuelState);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  /** 없는 방으로 판정된 방 코드(만든 방이 아닌데 아무도 없었다) */
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const roomRef = useRef<RealtimeRoom | null>(null);
  const metaRef = useRef<LocalPresence | null>(null);
  const lastSentenceRef = useRef<number | undefined>(undefined);
  const characterRef = useRef(character);
  /** 호스트가 마지막으로 보낸 start(상대가 받을 때까지 다시 보낸다) */
  const pendingStartRef = useRef<PendingStart | null>(null);

  // 입장 / 퇴장
  useEffect(() => {
    const me: LocalPresence = { playerId: guest.playerId, nickname: guest.nickname, ready: false, round: 0, character: characterRef.current };
    metaRef.current = me;
    // 내가 "방 만들기"로 만든 방만 빈 방에 처음 들어가 열 수 있다. 그 밖엔 아무도 없으면 없는 방
    const room = getRealtimeAdapter().join(code, me, { allowCreate: isCreatedRoom("duel", code) });
    roomRef.current = room;
    const offPresence = room.onPresence((members) => dispatch({ type: "presence", members, now: Date.now() }));
    const offEvent = room.onEvent((event) => dispatch({ type: "event", event, now: Date.now() }));
    const offStatus = room.onStatus((s) => (s === "not-found" ? setNotFoundCode(code) : setConnection(s)));
    return () => {
      offPresence();
      offEvent();
      offStatus();
      roomRef.current = null;
      pendingStartRef.current = null;
      void room.leave();
    };
  }, [code, guest.playerId, guest.nickname]);

  // 내 준비 상태·라운드·캐릭터를 presence 에 반영
  useEffect(() => {
    characterRef.current = character;
    const meta = metaRef.current;
    if (!meta) return;
    if (meta.ready === state.myReady && meta.round === state.round && meta.character === character) return;
    const next = { ...meta, ready: state.myReady, round: state.round, character };
    metaRef.current = next;
    roomRef.current?.updatePresence(next);
  }, [state.myReady, state.round, character]);

  /** 보내고, 내 상태에도 바로 반영(broadcast 는 나에게 돌아오지 않음) */
  const send = useCallback((event: DuelEvent) => {
    roomRef.current?.send(event);
    dispatch({ type: "event", event, now: Date.now() });
  }, []);

  const setReady = useCallback(
    (ready: boolean) => {
      dispatch({ type: "setReady", ready });
      send({ type: "ready", playerId: guest.playerId, round: state.round, ready });
    },
    [send, guest.playerId, state.round],
  );

  // 호스트: 대기실(둘 다 준비 → 잠깐 뒤), 판 사이(결과를 보여 준 뒤), 재대결(둘 다 누르면 바로) start.
  // 조건이 풀리면(준비 취소·상대 끊김) 타이머를 지워 보내지 않는다
  const startRound = hostStartRound(state);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    if (startRound === null) return;
    const delay = hostStartDelay(stateRef.current, Date.now());
    const timer = window.setTimeout(() => {
      const s = stateRef.current;
      if (hostStartRound(s) !== startRound) return;
      const last = lastSentenceRef.current;
      const used = [...sentencesToAvoid(s), ...(last === undefined ? [] : [last])];
      const now = Date.now();
      const event = buildStartEvent({ meId: guest.playerId, round: startRound, usedSentenceIds: used, now });
      send(event);
      pendingStartRef.current = pendingStartOf(event, now);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [startRound, state.phase, send, guest.playerId]);

  // 호스트: 상대가 start 를 못 받은 것 같으면 같은 start 를 1초마다 다시 보낸다(lib/duel/start-resend.ts).
  // 카운트다운·경기 중에만 돌고, 받은 게 확인되거나 판이 끝나거나 상대가 나가면 멈춘다
  const inRound = state.phase === "countdown" || state.phase === "playing";
  useEffect(() => {
    if (!inRound) {
      pendingStartRef.current = null;
      return;
    }
    const timer = window.setInterval(() => {
      if (!pendingStartRef.current) return;
      const step = stepStartResend(stateRef.current, pendingStartRef.current, Date.now());
      pendingStartRef.current = step.pending;
      if (step.send && step.pending) roomRef.current?.send(step.pending.event);
    }, 250);
    return () => window.clearInterval(timer);
  }, [inRound]);

  useEffect(() => {
    if (state.sentenceId !== null) lastSentenceRef.current = state.sentenceId;
  }, [state.sentenceId]);

  // 상태 머신 tick(시작·마감·재접속 대기·재대결 시간 초과). 화면 시계는 play.tsx 의 useDisplayClock 이 따로 돌린다
  const ticking =
    state.phase === "countdown" ||
    state.phase === "playing" ||
    state.phase === "between" ||
    (state.phase === "finished" && state.rematchSince !== null && !state.rematchTimedOut);
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => {
      dispatch({ type: "tick", now: Date.now() });
    }, 100);
    return () => window.clearInterval(timer);
  }, [ticking]);

  const status = withNotFound(roomStatus(state), notFoundCode === code);
  // 정상 입장한 방은 이 탭에 기억: 혼자 남아 새로고침해도 없는 방으로 막히지 않는다
  useEffect(() => {
    if (shouldRememberJoinedRoom(status)) rememberCreatedRoom("duel", code);
  }, [status, code]);
  // 세 번째 입장자는 바로 나간다
  useEffect(() => {
    if (status === "full") void roomRef.current?.leave();
  }, [status]);

  // 판마다 기록(로그인 → 내 기록, 비로그인 → 게스트 기록). 실패해도 무시
  const recordedRound = useRef(-1);
  useEffect(() => {
    const round = lastRound(state);
    if (!round || recordedRound.current >= round.round) return;
    const save = duelRowToSave({ state, roomCode: code, nickname: guest.nickname, auth });
    if (!save) return;
    recordedRound.current = round.round;
    void (save.kind === "member" ? saveRecord(save.row) : recordMatchResult(save.row));
  }, [state, code, guest.nickname, auth]);

  // 오타 명장면: 판마다 내 오타를 모아 두고(화면에만), 판이 끝날 때마다 이번 시리즈에서 고른 하나를 상대에게 보낸다.
  // 저장·로그·오류 보고로는 보내지 않는다
  const slipsRef = useRef(new Map<number, readonly Slip[]>());
  const reportSlips = useCallback((round: number, slips: readonly Slip[]) => {
    slipsRef.current.set(round, slips);
  }, []);
  const closedRound = lastRound(state)?.round ?? null;
  const sentSlipRound = useRef<number | null>(null);
  useEffect(() => {
    if (closedRound === null || sentSlipRound.current === closedRound) return;
    const s = stateRef.current;
    const event = mySlipEvent(s, slipsRef.current);
    if (!event) return;
    sentSlipRound.current = closedRound;
    // 지난 시리즈의 판은 버린다
    const first = s.rounds[0]?.round ?? closedRound;
    for (const round of slipsRef.current.keys()) if (round < first) slipsRef.current.delete(round);
    send(event);
  }, [closedRound, send]);

  const toLobby = useCallback(() => dispatch({ type: "toLobby" }), []);

  return { state, status, connection, send, setReady, toLobby, reportSlips };
}
