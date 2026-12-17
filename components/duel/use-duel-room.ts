"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Guest } from "@/lib/duel/identity";
import { createDuelState, duelReducer, roomStatus, shouldHostStart } from "@/lib/duel/machine";
import type { DuelEvent } from "@/lib/duel/protocol";
import type { AuthState } from "@/lib/auth/state";
import { recordMatchResult } from "@/lib/duel/records";
import { buildStartEvent } from "@/lib/duel/view";
import { saveRecord } from "@/lib/records/api";
import { duelRowToSave } from "@/lib/records/rows";
import { getRealtimeAdapter, type ConnectionStatus, type LocalPresence, type RealtimeRoom } from "@/lib/realtime";

/** 실시간 방 연결 + 대결 상태 머신 */
export function useDuelRoom(code: string, guest: Guest, auth: AuthState) {
  const [state, dispatch] = useReducer(duelReducer, guest.playerId, createDuelState);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [now, setNow] = useState(0);
  const roomRef = useRef<RealtimeRoom | null>(null);
  const metaRef = useRef<LocalPresence | null>(null);
  const lastSentenceRef = useRef<number | undefined>(undefined);

  // 입장 / 퇴장
  useEffect(() => {
    const me: LocalPresence = { playerId: guest.playerId, nickname: guest.nickname, ready: false, round: 0 };
    metaRef.current = me;
    const room = getRealtimeAdapter().join(code, me);
    roomRef.current = room;
    const offPresence = room.onPresence((members) => dispatch({ type: "presence", members, now: Date.now() }));
    const offEvent = room.onEvent((event) => dispatch({ type: "event", event, now: Date.now() }));
    const offStatus = room.onStatus(setConnection);
    return () => {
      offPresence();
      offEvent();
      offStatus();
      roomRef.current = null;
      void room.leave();
    };
  }, [code, guest.playerId, guest.nickname]);

  // 내 준비 상태·라운드를 presence 에 반영
  useEffect(() => {
    const meta = metaRef.current;
    if (!meta) return;
    if (meta.ready === state.myReady && meta.round === state.round) return;
    const next = { ...meta, ready: state.myReady, round: state.round };
    metaRef.current = next;
    roomRef.current?.updatePresence(next);
  }, [state.myReady, state.round]);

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

  // 호스트: 둘 다 준비되면 잠깐 뒤 start (그 사이 취소하면 보내지 않음)
  const hostShouldStart = shouldHostStart(state);
  useEffect(() => {
    if (!hostShouldStart) return;
    const timer = window.setTimeout(() => {
      send(buildStartEvent({ meId: guest.playerId, round: state.round, lastSentenceId: lastSentenceRef.current, now: Date.now() }));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [hostShouldStart, state.round, send, guest.playerId]);

  useEffect(() => {
    if (state.sentenceId !== null) lastSentenceRef.current = state.sentenceId;
  }, [state.sentenceId]);

  // 카운트다운·경기 중 시계
  const ticking = state.phase === "countdown" || state.phase === "playing";
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => {
      const at = Date.now();
      setNow(at);
      dispatch({ type: "tick", now: at });
    }, 100);
    return () => window.clearInterval(timer);
  }, [ticking]);

  // 세 번째 입장자는 바로 나간다
  const status = roomStatus(state);
  useEffect(() => {
    if (status === "full") void roomRef.current?.leave();
  }, [status]);

  // 결과 기록(선택). 실패해도 무시
  // 경기 기록(로그인 → 내 기록, 비로그인 → 게스트 기록). 실패해도 무시
  const recordedRound = useRef(-1);
  useEffect(() => {
    if (recordedRound.current === state.round) return;
    const save = duelRowToSave({ state, roomCode: code, nickname: guest.nickname, auth });
    if (!save) return;
    recordedRound.current = state.round;
    void (save.kind === "member" ? saveRecord(save.row) : recordMatchResult(save.row));
  }, [state, code, guest.nickname, auth]);

  return { state, status, connection, now, send, setReady };
}
