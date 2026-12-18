/**
 * 게임 시작 카운트다운 효과음 연결부(순수).
 * - 모드별 화면 상태 → CountdownSnapshot 으로 바꾸는 함수(맞대결·배터리·퀴즈)
 * - 관찰값을 받아 stepCountdownCue 로 "새로 생긴" cue 만 재생기로 넘기는 추적기
 * 컴포넌트 훅(components/use-countdown-sound.ts)은 이 추적기에 관찰값을 넘기기만 한다.
 * 모드별 lib 에 의존하지 않도록 단계 이름은 문자열로 받는다.
 */
import {
  INITIAL_COUNTDOWN_CUE_STATE,
  stepCountdownCue,
  type CountdownCue,
  type CountdownKey,
  type CountdownSnapshot,
  type CountdownStage,
} from "./countdown-cue";

export interface ModeCountdownView {
  /** 판 구분 값 */
  key: CountdownKey;
  /** 모드의 화면 단계 이름 */
  phase: string;
  /** 화면에 보이는 남은 초(카운트다운 숫자와 같은 계산) */
  seconds: number;
}

interface StageMap {
  countdown: readonly string[];
  live: readonly string[];
}

const stageOf = (phase: string, map: StageMap): CountdownStage =>
  map.countdown.includes(phase) ? "countdown" : map.live.includes(phase) ? "live" : "idle";

const snapshotOf = (view: ModeCountdownView, map: StageMap): CountdownSnapshot => ({
  key: view.key,
  stage: stageOf(view.phase, map),
  seconds: view.seconds,
});

const DUEL: StageMap = { countdown: ["countdown"], live: ["playing"] };
/** 관전(watching)은 시작 카운트다운을 보여 주지 않으므로 idle */
const BATTERY: StageMap = { countdown: ["countdown"], live: ["playing"] };
/** 문제(question)와 정답 공개(reveal) 모두 경기 중: 문제 사이에는 울리지 않는다 */
const QUIZ: StageMap = { countdown: ["countdown"], live: ["question", "reveal"] };

/** 맞대결: 라운드 번호로 판을 구분한다(같은 라운드의 startAt 변경은 같은 판) */
export const duelCountdownSnapshot = (v: { round: number; phase: string; seconds: number }): CountdownSnapshot =>
  snapshotOf({ key: v.round, phase: v.phase, seconds: v.seconds }, DUEL);

/** 배터리 쟁탈전: 게임 번호로 판을 구분한다 */
export const batteryCountdownSnapshot = (v: { game: number | null; phase: string; seconds: number }): CountdownSnapshot =>
  snapshotOf({ key: v.game, phase: v.phase, seconds: v.seconds }, BATTERY);

/** 단어 퀴즈전: 게임 번호로 판을 구분한다 */
export const quizCountdownSnapshot = (v: { game: number | null; phase: string; seconds: number }): CountdownSnapshot =>
  snapshotOf({ key: v.game, phase: v.phase, seconds: v.seconds }, QUIZ);

export interface CountdownCueTracker {
  /** 관찰값을 넘긴다. 이번에 처음 생긴 cue 만 재생한다 */
  observe: (snap: CountdownSnapshot) => void;
}

export const createCountdownCueTracker = (play: (cue: CountdownCue) => void): CountdownCueTracker => {
  let state = INITIAL_COUNTDOWN_CUE_STATE;
  return {
    observe: (snap) => {
      const step = stepCountdownCue(state, snap);
      state = step.state;
      for (const cue of step.cues) {
        try {
          play(cue);
        } catch {
          // 소리 실패는 게임 흐름을 막지 않는다
        }
      }
    },
  };
};
