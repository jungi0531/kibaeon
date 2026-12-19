/**
 * 벽 뚫기 게임 엔진(순수). 컴포넌트는 rAF 에서 tick 을, 입력에서 submitText 를 부르고 그리기만 한다.
 *
 * - 시간 기준 진행: 벽마다 elapsedMs 가 limitMs 에 닿으면 시간 초과 충돌. dt 는 0~100ms 로 자른다(clampDt).
 * - 이산 이벤트(통과·충돌·다음 벽·게임 오버)가 있을 때만 version 이 오른다. 컴포넌트는 version 이 바뀔 때만 setState 한다.
 * - 난이도: 1~3벽 워밍업(여유 배율) → 5벽마다 한 단계 빨라지고 배율 하한이 있다. 10벽마다 3지선다 보스 벽.
 * - 점수: 기본점 × 콤보 배수(상한 2.0) + 타이밍 보너스(쾌속·아슬아슬). 보스 통과 시 하트 +1(가득이면 +150점).
 * - 충돌: 2초 피드백(480ms 스킵 잠금 뒤 Enter·Space·무대 탭으로 넘김). 마지막 하트면 0.5초 뒤 게임 오버.
 * - 틀린 벽만 다시 도전(retry): 주어진 벽만 1.35배 느리게, 하트를 잃지 않고, 다 치면 끝.
 */
import { countJamo } from "@/lib/hangul";
import { BOSS_WALLS, bossWallsFor, normalWallsFor } from "./data";
import { resolveAttempt } from "./jamo-match";
import { shuffle, type Rng } from "./rng";
import type { WallPack, WallQuestion } from "./types";

export type WallDevice = "pc" | "mobile";
export type WallMode = "normal" | "retry";
export type WallPhase = "playing" | "passing" | "crashing" | "over";
export type TimingKind = "fast" | "close";

export const MAX_HEARTS = 3;
export const BOSS_EVERY = 10;

/** 통과 연출: 히트스톱 → 찢어짐·양옆 벽 확장 → 다음 벽 */
export const HITSTOP_MS = 50;
export const BURST_MS = 120;
export const PASS_TRANSITION_MS = 420;
/** 충돌 피드백 */
export const CRASH_FEEDBACK_MS = 2000;
export const FINAL_CRASH_MS = 500;
export const SKIP_LOCK_MS = 480;

export const TIMING = {
  pc: { decisionMs: 1700, perJamoMs: 190 },
  /** 모바일: 자모당 +40%, 판단 +350ms */
  mobilePerJamoRatio: 1.4,
  mobileDecisionExtraMs: 350,
  bossDecisionExtraMs: 600,
  warmupWalls: 3,
  warmupSlack: 1.3,
  tierEvery: 5,
  tierStep: 0.06,
  minFactor: 0.62,
  minLimitMs: { pc: 1800, mobile: 2500 },
  retrySlack: 1.35,
} as const;

export const SCORE = {
  base: 100,
  bossBase: 200,
  comboStep: 0.1,
  comboCap: 2,
  fastMax: 0.45,
  closeMin: 0.85,
  fastBonus: 50,
  closeBonus: 30,
  fullHeartBonus: 150,
} as const;

/* ------------------------------------------------------------------ 시간 */

export const clampDt = (rawDt: number): number => (Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 100) : 0);

export const timingProfile = (device: WallDevice): { decisionMs: number; perJamoMs: number } =>
  device === "mobile"
    ? {
        decisionMs: TIMING.pc.decisionMs + TIMING.mobileDecisionExtraMs,
        perJamoMs: TIMING.pc.perJamoMs * TIMING.mobilePerJamoRatio,
      }
    : { ...TIMING.pc };

const speedTier = (wallNo: number): number => (wallNo <= TIMING.warmupWalls ? 0 : Math.floor((wallNo - 1) / TIMING.tierEvery));

export const difficultyFor = (wallNo: number): number => 1 + speedTier(wallNo);

/** 제한시간 배율. 워밍업이면 여유를 더 주고, 단계가 오를수록 줄되 하한 아래로는 안 간다 */
export const speedFactor = (wallNo: number): number => {
  if (wallNo <= TIMING.warmupWalls) return TIMING.warmupSlack;
  return Math.max(TIMING.minFactor, 1 - TIMING.tierStep * speedTier(wallNo));
};

export const isBossWall = (wallNo: number): boolean => wallNo > 0 && wallNo % BOSS_EVERY === 0;

export const timeLimitMs = ({
  wallNo,
  jamo,
  device,
  boss,
  mode,
}: {
  wallNo: number;
  jamo: number;
  device: WallDevice;
  boss: boolean;
  mode: WallMode;
}): number => {
  const { decisionMs, perJamoMs } = timingProfile(device);
  const raw = (decisionMs + (boss ? TIMING.bossDecisionExtraMs : 0) + jamo * perJamoMs) * speedFactor(wallNo);
  const limit = Math.max(TIMING.minLimitMs[device], Math.round(raw));
  return mode === "retry" ? Math.round(limit * TIMING.retrySlack) : limit;
};

/* ------------------------------------------------------------------ 점수 */

/** 이번 통과로 된 콤보(1부터) → 배수 */
export const comboMultiplier = (combo: number): number =>
  Math.min(SCORE.comboCap, 1 + SCORE.comboStep * Math.max(0, combo - 1));

export const timingBonus = (progress: number): { kind: TimingKind | null; bonus: number } => {
  if (progress <= SCORE.fastMax) return { kind: "fast", bonus: SCORE.fastBonus };
  if (progress >= SCORE.closeMin) return { kind: "close", bonus: SCORE.closeBonus };
  return { kind: null, bonus: 0 };
};

export const passScore = ({ boss, combo, progress }: { boss: boolean; combo: number; progress: number }) => {
  const base = boss ? SCORE.bossBase : SCORE.base;
  const { kind, bonus } = timingBonus(progress);
  return { points: Math.round(base * comboMultiplier(combo)) + bonus, timing: kind };
};

/* ------------------------------------------------------------------ 상태 */

export interface WallRun {
  /** 벽마다 다른 키(입력 잔여 방어·연출 키) */
  serial: number;
  /** 몇 번째 벽(1부터) */
  number: number;
  question: WallQuestion;
  /** 화면 문 순서 */
  doors: readonly string[];
  limitMs: number;
  elapsedMs: number;
}

export interface PassInfo {
  doorIndex: number;
  points: number;
  timing: TimingKind | null;
  boss: boolean;
  healed: boolean;
  heartBonus: number;
}

export interface CrashInfo {
  question: WallQuestion;
  /** 친 틀린 표기. 시간 초과면 null */
  typed: string | null;
  doorIndex: number | null;
  /** 마지막 하트였음(짧은 충돌 뒤 게임 오버) */
  final: boolean;
  durationMs: number;
}

export interface WallGameState {
  mode: WallMode;
  device: WallDevice;
  pack: WallPack;
  phase: WallPhase;
  version: number;
  hearts: number;
  score: number;
  combo: number;
  maxCombo: number;
  cleared: number;
  /** 돌파한 보스 벽 수 */
  bossCleared: number;
  wall: WallRun;
  phaseElapsedMs: number;
  queue: readonly WallQuestion[];
  bossQueue: readonly WallQuestion[];
  missed: readonly WallQuestion[];
  lastPass: PassInfo | null;
  crash: CrashInfo | null;
}

export const wallProgress = (wall: WallRun): number =>
  wall.limitMs > 0 ? Math.min(1, Math.max(0, wall.elapsedMs / wall.limitMs)) : 1;

const buildWall = (state: Pick<WallGameState, "device" | "mode">, question: WallQuestion, number: number, serial: number, rng: Rng): WallRun => ({
  serial,
  number,
  question,
  doors: shuffle(question.options, rng),
  limitMs: timeLimitMs({ wallNo: number, jamo: countJamo(question.answer), device: state.device, boss: question.boss, mode: state.mode }),
  elapsedMs: 0,
});

/** 다음 문제를 큐에서 뽑는다. 큐가 비면(일반 모드) 팩을 다시 섞어 채운다. 다시 도전은 비면 null */
const draw = (
  state: Pick<WallGameState, "mode" | "pack" | "queue" | "bossQueue">,
  number: number,
  previous: WallQuestion | null,
  rng: Rng,
): { question: WallQuestion; queue: readonly WallQuestion[]; bossQueue: readonly WallQuestion[] } | null => {
  if (state.mode === "retry") {
    const [question, ...rest] = state.queue;
    return question ? { question, queue: rest, bossQueue: state.bossQueue } : null;
  }
  const boss = isBossWall(number);
  const refill = () => {
    const pool = boss ? bossWallsFor(state.pack) : normalWallsFor(state.pack);
    const list = shuffle(pool.length > 0 ? pool : BOSS_WALLS, rng);
    // 큐를 새로 채울 때 바로 앞 문제가 첫 번째로 오지 않게
    if (list.length > 1 && list[0].id === previous?.id) [list[0], list[1]] = [list[1], list[0]];
    return list;
  };
  const source = boss ? state.bossQueue : state.queue;
  const [question, ...rest] = source.length > 0 ? source : refill();
  return boss ? { question, queue: state.queue, bossQueue: rest } : { question, queue: rest, bossQueue: state.bossQueue };
};

export const createWallGame = ({
  pack,
  device,
  mode,
  rng,
  questions = [],
}: {
  pack: WallPack;
  device: WallDevice;
  mode: WallMode;
  rng: Rng;
  /** 다시 도전할 벽(mode: retry) */
  questions?: readonly WallQuestion[];
}): WallGameState => {
  const base = {
    mode,
    device,
    pack,
    queue: mode === "retry" ? shuffle(questions, rng) : shuffle(normalWallsFor(pack), rng),
    bossQueue: mode === "retry" ? [] : shuffle(bossWallsFor(pack), rng),
  };
  const first = draw(base, 1, null, rng);
  const placeholder = questions[0] ?? normalWallsFor(pack)[0];
  return {
    ...base,
    queue: first?.queue ?? [],
    bossQueue: first?.bossQueue ?? [],
    phase: first ? "playing" : "over",
    version: 0,
    hearts: MAX_HEARTS,
    score: 0,
    combo: 0,
    maxCombo: 0,
    cleared: 0,
    bossCleared: 0,
    wall: buildWall(base, first?.question ?? placeholder, 1, 1, rng),
    phaseElapsedMs: 0,
    missed: [],
    lastPass: null,
    crash: null,
  };
};

const nextWall = (state: WallGameState, rng: Rng): WallGameState => {
  const number = state.wall.number + 1;
  const drawn = draw(state, number, state.wall.question, rng);
  if (!drawn) return { ...state, phase: "over", version: state.version + 1, phaseElapsedMs: 0 };
  return {
    ...state,
    phase: "playing",
    version: state.version + 1,
    phaseElapsedMs: 0,
    queue: drawn.queue,
    bossQueue: drawn.bossQueue,
    wall: buildWall(state, drawn.question, number, state.wall.serial + 1, rng),
    crash: null,
  };
};

const addMissed = (missed: readonly WallQuestion[], q: WallQuestion): readonly WallQuestion[] =>
  missed.some((m) => m.id === q.id) ? missed : [...missed, q];

const crash = (state: WallGameState, typed: string | null, doorIndex: number | null): WallGameState => {
  const hearts = state.mode === "retry" ? state.hearts : Math.max(0, state.hearts - 1);
  const final = state.mode === "normal" && hearts === 0;
  return {
    ...state,
    phase: "crashing",
    version: state.version + 1,
    phaseElapsedMs: 0,
    hearts,
    combo: 0,
    missed: addMissed(state.missed, state.wall.question),
    lastPass: null,
    crash: { question: state.wall.question, typed, doorIndex, final, durationMs: final ? FINAL_CRASH_MS : CRASH_FEEDBACK_MS },
  };
};

const pass = (state: WallGameState, doorIndex: number): WallGameState => {
  const combo = state.combo + 1;
  const boss = state.wall.question.boss;
  const { points, timing } = passScore({ boss, combo, progress: wallProgress(state.wall) });
  const healed = boss && state.hearts < MAX_HEARTS;
  const heartBonus = boss && !healed ? SCORE.fullHeartBonus : 0;
  return {
    ...state,
    phase: "passing",
    version: state.version + 1,
    phaseElapsedMs: 0,
    combo,
    maxCombo: Math.max(state.maxCombo, combo),
    cleared: state.cleared + 1,
    bossCleared: state.bossCleared + (boss ? 1 : 0),
    hearts: healed ? state.hearts + 1 : state.hearts,
    score: state.score + points + heartBonus,
    lastPass: { doorIndex, points: points + heartBonus, timing, boss, healed, heartBonus },
    crash: null,
  };
};

/** 입력이 문 표기와 정확히 같으면 통과·충돌. 그 밖에는 같은 상태를 돌려준다 */
export const submitText = (state: WallGameState, text: string): WallGameState => {
  if (state.phase !== "playing") return state;
  const attempt = resolveAttempt(text, state.wall.doors, state.wall.question.answer);
  if (!attempt) return state;
  return attempt.kind === "pass" ? pass(state, attempt.index) : crash(state, attempt.text, attempt.index);
};

export const tick = (state: WallGameState, rawDt: number, rng: Rng): WallGameState => {
  const dt = clampDt(rawDt);
  switch (state.phase) {
    case "playing": {
      const elapsedMs = state.wall.elapsedMs + dt;
      const next = { ...state, wall: { ...state.wall, elapsedMs: Math.min(elapsedMs, state.wall.limitMs) } };
      return elapsedMs >= state.wall.limitMs ? crash(next, null, null) : next;
    }
    case "passing": {
      const phaseElapsedMs = state.phaseElapsedMs + dt;
      return phaseElapsedMs >= PASS_TRANSITION_MS ? nextWall(state, rng) : { ...state, phaseElapsedMs };
    }
    case "crashing": {
      const phaseElapsedMs = state.phaseElapsedMs + dt;
      if (phaseElapsedMs < (state.crash?.durationMs ?? CRASH_FEEDBACK_MS)) return { ...state, phaseElapsedMs };
      return state.crash?.final ? { ...state, phase: "over", version: state.version + 1, phaseElapsedMs } : nextWall(state, rng);
    }
    default:
      return state;
  }
};

/** 충돌 피드백을 넘길 수 있는지: 마지막 하트가 아니고 480ms 잠금이 풀렸을 때 */
export const canSkipCrash = (state: WallGameState): boolean =>
  state.phase === "crashing" && !state.crash?.final && state.phaseElapsedMs >= SKIP_LOCK_MS;

export const skipCrash = (state: WallGameState, rng: Rng): WallGameState => (canSkipCrash(state) ? nextWall(state, rng) : state);
