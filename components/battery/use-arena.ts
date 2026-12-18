"use client";

/**
 * 아레나 연출 훅. 계산은 모두 lib/battery/* 의 순수 함수(actor·intent·progress·view)이고, 여기서는 시간·타이머·이벤트를 잇기만 한다.
 * - 내 캐릭터: 로컬 입력값으로 즉시 움직인다(네트워크를 기다리지 않음). 제출하면 먼저 돌진하고 방장 결과로 확정/복귀.
 * - 남의 캐릭터: 받은 intent(TTL·spawnId 확인)로 다가가고, recentActions(확정 행동)로 돌진·임팩트를 재생.
 * - 입력창은 건드리지 않는다(포커스·입력 계속 가능).
 */
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type RefObject } from "react";
import { DASH_MS, nextActorsDeadline, stepActors, tickActors, type ActorEvent, type Actors } from "@/lib/battery/actor";
import { attackAimFor, findMutualAttack, type AttackAim } from "@/lib/battery/clash";
import { isAlive, type BatteryGame, type SlotId } from "@/lib/battery/engine";
import {
  NO_INTENT,
  intentFor,
  intentSendDecision,
  liveIntent,
  nextIntentExpiry,
  type IntentPayload,
  type IntentStore,
  type IntentTarget,
  type SentIntent,
} from "@/lib/battery/intent";
import { lockTarget } from "@/lib/battery/progress";
import type { LateNotice, MyTargets } from "@/lib/battery/room";
import { actionsToPlay, batteryChanges, type ActionCursor } from "@/lib/battery/view";
import { isMeasuredSize, type Size } from "@/lib/battery/arena";
import { playKeySound } from "@/lib/sound";

/** 요소 크기(ResizeObserver). 재기 전에는 null, 0×0 같은 못 쓰는 측정은 무시하고 이전 값을 유지한다 */
export function useElementSize<T extends HTMLElement>(ref: RefObject<T | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (!isMeasuredSize({ width, height })) return;
      setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** 입력이 향하는 단어(후보가 하나로 좁혀질 때 정하고, 벗어나기 전까지 유지) */
export function useLockedTarget(value: string, words: readonly string[]): string | null {
  const [locked, setLocked] = useState<string | null>(null);
  const next = lockTarget(locked, value, words);
  if (next !== locked) setLocked(next);
  return next;
}

const intentKey = (p: IntentPayload): string => {
  const t = p.target;
  if (t === null) return "-";
  return `${t.kind === "attack" ? `a:${t.targetId}` : `f:${t.slotId}:${t.spawnId}`}@${p.progress}`;
};

/** 내 intent 를 180ms 쓰로틀로 보낸다(목표가 바뀌거나 초기화되면 즉시, 같은 값이면 보내지 않음). 판이 바뀌면 처음부터 */
function useIntentSender(payload: IntentPayload, game: number, send: (p: IntentPayload) => void) {
  const key = intentKey(payload);
  const latestRef = useRef(payload);
  const lastRef = useRef<SentIntent | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameRef = useRef(game);

  useEffect(() => {
    latestRef.current = payload;
  });

  useEffect(() => {
    if (gameRef.current !== game) {
      gameRef.current = game;
      lastRef.current = null;
    }
    const flush = () => {
      timerRef.current = null;
      const now = Date.now();
      const next = latestRef.current;
      const decision = intentSendDecision(lastRef.current, next, now);
      if (decision.kind === "send") {
        send(next);
        lastRef.current = { payload: next, at: now };
      } else if (decision.kind === "wait") {
        timerRef.current = window.setTimeout(flush, decision.at - now);
      }
    };
    if (timerRef.current !== null) {
      // 이미 기다리는 중: 목표가 바뀐 경우(즉시 전송)만 앞당긴다
      if (intentSendDecision(lastRef.current, latestRef.current, Date.now()).kind !== "send") return;
      window.clearTimeout(timerRef.current);
    }
    flush();
  }, [key, game, send]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
}

/** 무대 위 한 번의 효과(스파크·충격파·숫자 팝업) */
export type ArenaFx =
  | { key: number; kind: "hit"; victimId: string; attackerId: string | null; aim: AttackAim }
  | { key: number; kind: "clash"; a: string; b: string; aim: AttackAim }
  | { key: number; kind: "pickup"; slotId: SlotId; actorId: string; delta: number };

const FX_SHOW_MS = 700;
const FX_MAX = 8;

type ActorsMsg = { type: "step"; id: string; event: ActorEvent; now: number } | { type: "tick"; now: number } | { type: "reset" };

const actorsReducer = (s: Actors, m: ActorsMsg): Actors => {
  if (m.type === "reset") return Object.keys(s).length === 0 ? s : {};
  if (m.type === "tick") return tickActors(s, m.now);
  return stepActors(s, m.id, m.event, m.now);
};

const targetForWord = (targets: MyTargets, word: string): IntentTarget | null => {
  const a = targets.attacks.find((x) => x.word === word);
  if (a) return { kind: "attack", targetId: a.playerId };
  const f = targets.floors.find((x) => x.word === word);
  return f ? { kind: "floor", slotId: f.slotId, spawnId: f.spawnId } : null;
};

export interface ArenaState {
  actors: Actors;
  /** 내가 지금 노리는 목표(조준선) */
  aim: IntentTarget | null;
  fx: ArenaFx[];
  /** playerId → 맞은 횟수(캐릭터 흔들림) */
  hits: Readonly<Record<string, number>>;
  /** 자연 방전 때 좌석 옆 "-1"(playerId → 변화량·재생 키). 공격·줍기 숫자는 임팩트 효과(fx)가 보여 준다 */
  deltas: Readonly<Record<string, { delta: number; deltaKey: number }>>;
  /** 내가 제출한 단어 → 바로 돌진(결과는 방장이 확정) */
  dash: (word: string) => void;
}

export function useArena({
  game,
  meId,
  value,
  targets,
  canType,
  intents,
  late,
  sendIntent,
}: {
  game: BatteryGame;
  meId: string;
  value: string;
  targets: MyTargets;
  canType: boolean;
  intents: IntentStore;
  late: LateNotice | null;
  sendIntent: (p: IntentPayload) => void;
}): ArenaState {
  const [actors, dispatch] = useReducer(actorsReducer, {});
  const actorsRef = useRef<Actors>(actors);
  useEffect(() => {
    actorsRef.current = actors;
  }, [actors]);
  const [fx, setFx] = useState<ArenaFx[]>([]);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [deltas, setDeltas] = useState<Record<string, { delta: number; deltaKey: number }>>({});
  const timersRef = useRef<Set<number>>(new Set());
  const fxKeyRef = useRef(0);
  /** 동시 맞공격으로 판명된 공격 seq(먼저 예약된 피격 넉백을 건너뛴다) */
  const clashSeqRef = useRef<Set<number>>(new Set());

  const later = useCallback((ms: number, f: () => void) => {
    const timers = timersRef.current;
    const t = window.setTimeout(() => {
      timers.delete(t);
      f();
    }, ms);
    timers.add(t);
  }, []);
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers) window.clearTimeout(t);
      timers.clear();
    };
  }, []);

  // 내 입력 → 목표 고정 → intent(내 캐릭터 즉시 + 남들에게 쓰로틀 전송)
  const locked = useLockedTarget(canType ? value : "", targets.words);
  const myIntent = canType ? intentFor(locked, value, targets) : NO_INTENT;
  const myKey = intentKey(myIntent);
  useIntentSender(myIntent, game.game, sendIntent);
  const myIntentRef = useRef(myIntent);
  useEffect(() => {
    myIntentRef.current = myIntent;
  });
  useEffect(() => {
    dispatch({ type: "step", id: meId, event: { type: "intent", intent: myIntentRef.current }, now: Date.now() });
  }, [myKey, meId]);

  // 남의 intent: TTL 이 지나면 다시 그려 자리로 돌려보낸다
  const [clock, setClock] = useState(0);
  useEffect(() => {
    const now = Date.now();
    const at = nextIntentExpiry(intents, now);
    if (at === null) return;
    const t = window.setTimeout(() => setClock(Date.now()), at - now);
    return () => window.clearTimeout(t);
  }, [intents, clock]);
  useEffect(() => {
    const now = Date.now();
    for (const p of game.players) {
      if (p.playerId === meId) continue;
      dispatch({ type: "step", id: p.playerId, event: { type: "intent", intent: liveIntent(p.playerId, intents[p.playerId], game, now) }, now });
    }
  }, [intents, game, meId, clock]);

  // 방전·탈락 → 잠듦 / 새 판에서 살아나면 다시
  useEffect(() => {
    const now = Date.now();
    for (const p of game.players) dispatch({ type: "step", id: p.playerId, event: { type: "power", alive: isAlive(p) }, now });
  }, [game]);

  // 확정 행동(recentActions) 재생: 돌진 → 임팩트(스파크·넉백·숫자) → 복귀
  const cursorRef = useRef<ActionCursor | null>(null);
  const prevGameRef = useRef<BatteryGame | null>(null);
  useEffect(() => {
    const prev = prevGameRef.current;
    prevGameRef.current = game;
    const { play, cursor } = actionsToPlay(cursorRef.current, game);
    const newGame = cursorRef.current === null || cursorRef.current.game !== game.game;
    cursorRef.current = cursor;
    if (newGame) {
      clashSeqRef.current.clear();
      dispatch({ type: "reset" });
      for (const p of game.players) dispatch({ type: "step", id: p.playerId, event: { type: "power", alive: isAlive(p) }, now: Date.now() });
      return;
    }
    const pushFx = (item: ArenaFx) => {
      setFx((list) => [...list, item].slice(-FX_MAX));
      later(FX_SHOW_MS, () => setFx((list) => list.filter((x) => x.key !== item.key)));
    };
    const clashed = new Set<number>();
    for (const action of play) {
      const now = Date.now();
      if (action.kind === "attack" && action.actorId && action.targetId) {
        const { actorId, targetId } = action;
        const current = actorsRef.current;
        const mutual = findMutualAttack(game.recentActions, action);
        const aim = attackAimFor({ attackerId: actorId, victimId: targetId, actors: current, recent: game.recentActions, action });
        dispatch({ type: "step", id: actorId, event: { type: "confirm", target: { kind: "attack", targetId }, outcome: "attack", aim }, now });
        if (mutual && mutual.actorId && aim.kind === "clash") {
          // 먼저 출발한 상대 공격도 가운데 충돌 지점으로 돌린다
          const otherAim = attackAimFor({ attackerId: mutual.actorId, victimId: actorId, actors: current, recent: game.recentActions, action: mutual });
          const otherMode = current[mutual.actorId]?.mode;
          if (otherMode === "dashing" || otherMode === "bumping") {
            dispatch({ type: "step", id: mutual.actorId, event: { type: "aim", aim: otherAim }, now });
          }
          clashSeqRef.current.add(action.seq);
          clashSeqRef.current.add(mutual.seq);
          if (!clashed.has(mutual.seq)) {
            clashed.add(action.seq);
            later(DASH_MS, () => {
              for (const id of [actorId, targetId]) setHits((h) => ({ ...h, [id]: (h[id] ?? 0) + 1 }));
              pushFx({ key: ++fxKeyRef.current, kind: "clash", a: actorId, b: targetId, aim });
              playKeySound();
            });
          }
          continue;
        }
        const seq = action.seq;
        later(DASH_MS, () => {
          if (clashSeqRef.current.has(seq)) return;
          dispatch({ type: "step", id: targetId, event: { type: "knock" }, now: Date.now() });
          setHits((h) => ({ ...h, [targetId]: (h[targetId] ?? 0) + 1 }));
          pushFx({ key: ++fxKeyRef.current, kind: "hit", victimId: targetId, attackerId: actorId, aim });
          playKeySound();
        });
      } else if (action.kind === "pickup" && action.actorId && action.slotId !== null) {
        const { actorId, slotId } = action;
        const spawnId = prev?.slots[slotId].spawnId ?? game.slots[slotId].spawnId;
        dispatch({ type: "step", id: actorId, event: { type: "confirm", target: { kind: "floor", slotId, spawnId }, outcome: "pickup" }, now });
        later(DASH_MS, () => {
          pushFx({ key: ++fxKeyRef.current, kind: "pickup", slotId, actorId, delta: action.delta });
          playKeySound();
        });
      }
    }
    if (play.some((a) => a.kind === "drain")) {
      const changes = batteryChanges(prev, game);
      const key = ++fxKeyRef.current;
      setDeltas((d) => {
        const next = { ...d };
        for (const [id, delta] of Object.entries(changes.deltas)) if (delta < 0) next[id] = { delta: -1, deltaKey: key };
        return next;
      });
      playKeySound();
    }
  }, [game, later]);

  // 채갔어요·늦었어요 → 머쓱하게 복귀
  const lateAt = late?.at ?? null;
  useEffect(() => {
    if (lateAt !== null) dispatch({ type: "step", id: meId, event: { type: "reject" }, now: Date.now() });
  }, [lateAt, meId]);

  // 상태 마감(돌진 끝·복귀 끝 등) 타이머
  useEffect(() => {
    const at = nextActorsDeadline(actors);
    if (at === null) return;
    const t = window.setTimeout(() => dispatch({ type: "tick", now: Date.now() }), Math.max(0, at - Date.now()));
    return () => window.clearTimeout(t);
  }, [actors]);

  const targetsRef = useRef(targets);
  useEffect(() => {
    targetsRef.current = targets;
  });
  const dash = useCallback(
    (word: string) => {
      const target = targetForWord(targetsRef.current, word);
      if (!target) return;
      const aim =
        target.kind === "attack"
          ? attackAimFor({ attackerId: meId, victimId: target.targetId, actors: actorsRef.current, recent: [], action: null })
          : null;
      dispatch({ type: "step", id: meId, event: { type: "dash", target, outcome: "pending", aim }, now: Date.now() });
    },
    [meId],
  );

  return { actors, aim: myIntent.target, fx, hits, deltas, dash };
}
