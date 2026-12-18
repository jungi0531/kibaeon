/**
 * 경기 중 캐릭터 달리기 트랙의 순수 로직.
 * - 줄 순서: 언제나 내 줄이 먼저(위), 그다음 상대. 점수판(scoreSides)과 같은 순서다.
 * - 위치: 진행률(0..1)에 비례. 트랙 컴포넌트는 이 값을 그리기만 한다.
 * - 자세: 먼저 완주 → win, 늦게 완주 → 판이 끝날 때까지 idle, 오타 맞음 → hit, 치는 중 → typing.
 */
import type { CharacterState } from "@/lib/character/pose";
import type { CharacterId } from "@/lib/characters";
import type { CharView } from "@/lib/practice";
import type { DuelState, FinishInfo, ProgressInfo } from "./machine";
import { scoreSides } from "./view";

/** 키 수가 늘고 이 시간 안이면 "치는 중"(트랙 컴포넌트가 키마다 타이머를 다시 건다) */
export const TYPING_WINDOW_MS = 600;
/** 오타 흔들기는 이 간격에 한 번만 */
export const HIT_THROTTLE_MS = 700;
/** 흔들기(hit 자세)를 보여 주는 시간. 상대 흔들기는 보이는 동안 다시 걸지 않아 이것이 곧 간격이다 */
export const HIT_SHOW_MS = HIT_THROTTLE_MS;

export const clampProgress = (p: number): number => (Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0);

/** 이 사람이 이번 판에 가장 먼저(가장 짧은 시간으로) 완주했는지. 같은 시간(비김)이면 아무도 아니다 */
export const finishedFirst = (results: Readonly<Record<string, FinishInfo>>, playerId: string): boolean => {
  const mine = results[playerId];
  if (!mine) return false;
  return Object.entries(results).every(([id, r]) => id === playerId || r.timeMs > mine.timeMs);
};

export const laneState = (l: { finished: boolean; first: boolean; hit: boolean; typing: boolean }): CharacterState => {
  if (l.finished) return l.first ? "win" : "idle";
  if (l.hit) return "hit";
  return l.typing ? "typing" : "idle";
};

/* ------------------------------------------------------------------ 내 확정 오타 */

export interface TypoTracker {
  /** 지난 입력에서 틀림으로 확정된 위치(목표 밖 글자는 목표 길이 + i) */
  wrong: ReadonlySet<number>;
  lastHitAt: number | null;
}

export const createTypoTracker = (): TypoTracker => ({ wrong: new Set(), lastHitAt: null });

const wrongIndices = (view: { chars: readonly CharView[]; extra: string }): Set<number> => {
  const set = new Set<number>();
  view.chars.forEach((c, i) => {
    if (c.state === "wrong") set.add(i);
  });
  for (let i = 0; i < Array.from(view.extra).length; i++) set.add(view.chars.length + i);
  return set;
};

/**
 * 입력이 바뀔 때마다 부른다. 조합 중이 아닐 때 새로 "틀림"으로 확정된 글자가 생기면 hit.
 * 조합 중인 글자는 evaluateChars 가 이미 "composing" 으로 보류하고, 조합 중엔 아예 판정하지 않는다.
 * 빠르게 연달아 틀려도 HIT_THROTTLE_MS 에 한 번만.
 */
export const trackTypo = (
  tracker: TypoTracker,
  view: { chars: readonly CharView[]; extra: string },
  composing: boolean,
  now: number,
): { tracker: TypoTracker; hit: boolean } => {
  if (composing) return { tracker, hit: false };
  const wrong = wrongIndices(view);
  const fresh = [...wrong].some((i) => !tracker.wrong.has(i));
  const ready = tracker.lastHitAt === null || now - tracker.lastHitAt >= HIT_THROTTLE_MS;
  const hit = fresh && ready;
  return { tracker: { wrong, lastHitAt: hit ? now : tracker.lastHitAt }, hit };
};

/* ------------------------------------------------------------------ 상대 오타(선택) */

const slipGap = (p: ProgressInfo | undefined): number => (p ? Math.max(0, p.typedJamo - p.correctJamo) : 0);

/**
 * 상대가 막 어긋나기 시작했는지: 친 자모가 맞은 앞부분보다 길어지기 시작한 순간(0 → >0).
 * 자모 스트림은 IME 조합 중간 상태에서도 목표의 접두부라서 조합만으로는 생기지 않는다.
 */
export const opponentSlipped = (prev: ProgressInfo | undefined, next: ProgressInfo | undefined): boolean =>
  !!next && slipGap(prev) === 0 && slipGap(next) > 0;

/* ------------------------------------------------------------------ 줄 */

export interface RaceLane {
  playerId: string;
  name: string;
  isMe: boolean;
  character: CharacterId;
  /** 0..1 */
  progress: number;
  /** 팔 두드리기용 키 수(늘어날 때마다 한 번) */
  keystrokes: number;
  finished: boolean;
  /** 이번 판에 먼저 완주했는지 */
  first: boolean;
}

/** 트랙 두 줄(내 줄 먼저). 내 값은 지금 입력 세션에서, 상대 값은 progress·finish 이벤트에서 */
export const raceLanes = (s: DuelState, mine: { progress: number; keystrokes: number }): RaceLane[] =>
  scoreSides(s).map((side) => {
    const finished = !!s.results[side.playerId];
    const remote = s.progress[side.playerId];
    const progress = finished ? 1 : side.isMe ? mine.progress : (remote?.progress ?? 0);
    return {
      playerId: side.playerId,
      name: side.name,
      isMe: side.isMe,
      character: side.character,
      progress: clampProgress(progress),
      keystrokes: side.isMe ? mine.keystrokes : (remote?.typedJamo ?? 0),
      finished,
      first: finishedFirst(s.results, side.playerId),
    };
  });
