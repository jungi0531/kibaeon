/**
 * 게임 시작 카운트다운(3 · 2 · 1 · 시작!) 효과음을 "정확히 한 번씩" 내기 위한 순수 상태 전이.
 *
 * 화면은 리렌더·타이머 틱마다 같은 값을 여러 번 관찰한다. 그래서 소리를 관찰값에서 바로 내지 않고,
 * 이전 상태와 새 관찰값을 비교해 "이번에 처음 생긴" cue 만 돌려준다.
 *
 * - key: 판을 구분하는 값(맞대결 round, 배터리·퀴즈 game 번호). 바뀌면 처음부터 다시 센다.
 * - stage: idle(대기실·결과·관전 등) / countdown(시작 카운트다운) / live(경기 중).
 * - seconds: 화면에 보이는 남은 초(카운트다운일 때만 의미가 있다).
 *
 * 규칙
 * - 숫자는 3·2·1 만 낸다. 지금 보이는 숫자만 내고, 지나간 숫자를 몰아 내지 않는다.
 * - 같은 판에서 이미 낸 숫자보다 작은 숫자만 낸다(시작 시각이 뒤로 밀려 숫자가 다시 커져도 겹치지 않게).
 * - go 는 이 판의 카운트다운을 실제로 본 뒤, 화면이 "시작!"(0초)이 되거나 경기로 넘어갈 때 한 번만 낸다.
 *   처음부터 경기 중(늦은 합류·새로고침)이거나, 카운트다운 중에 대기실·결과로 빠지면 내지 않는다.
 */

export type CountdownCue = 3 | 2 | 1 | "go";
export type CountdownStage = "idle" | "countdown" | "live";
export type CountdownKey = string | number | null;

export interface CountdownSnapshot {
  key: CountdownKey;
  stage: CountdownStage;
  seconds: number;
}

export interface CountdownCueState {
  key: CountdownKey;
  /** 이 판의 카운트다운을 지금 보고 있는지(go 를 낼 자격) */
  counting: boolean;
  /** 이 판에서 마지막으로(가장 작게) 낸 숫자 */
  lowest: number | null;
  /** 이 판의 go 를 이미 냈거나, 더는 낼 수 없는지 */
  settled: boolean;
}

export interface CountdownCueStep {
  state: CountdownCueState;
  cues: CountdownCue[];
}

export const INITIAL_COUNTDOWN_CUE_STATE: CountdownCueState = { key: null, counting: false, lowest: null, settled: false };

const FIRST_TICK = 3;

const freshFor = (key: CountdownKey): CountdownCueState => ({ key, counting: false, lowest: null, settled: false });

const same = (a: CountdownCueState, b: CountdownCueState): boolean =>
  a.key === b.key && a.counting === b.counting && a.lowest === b.lowest && a.settled === b.settled;

/** 바뀐 게 없으면 이전 객체를 그대로 돌려준다 */
const settle = (prev: CountdownCueState, next: CountdownCueState, cues: CountdownCue[]): CountdownCueStep => ({
  state: cues.length === 0 && same(prev, next) ? prev : next,
  cues,
});

const asTick = (n: number): CountdownCue | null => (n === 3 || n === 2 || n === 1 ? n : null);

const onCountdown = (s: CountdownCueState, seconds: number): { state: CountdownCueState; cues: CountdownCue[] } => {
  if (s.settled || !Number.isFinite(seconds)) return { state: s, cues: [] };
  const shown = Math.max(0, Math.ceil(seconds));
  if (shown <= 0) {
    // 화면이 "시작!"을 보여 준다. 카운트다운을 보고 있었을 때만 go.
    return s.counting ? { state: { ...s, settled: true }, cues: ["go"] } : { state: { ...s, settled: true }, cues: [] };
  }
  const counting = { ...s, counting: true };
  const tick = shown <= FIRST_TICK ? asTick(shown) : null;
  if (tick === null || (s.lowest !== null && shown >= s.lowest)) return { state: counting, cues: [] };
  return { state: { ...counting, lowest: shown }, cues: [tick] };
};

const onLive = (s: CountdownCueState): { state: CountdownCueState; cues: CountdownCue[] } => {
  if (s.settled) return { state: s, cues: [] };
  return { state: { ...s, settled: true, counting: false }, cues: s.counting ? ["go"] : [] };
};

export const stepCountdownCue = (prev: CountdownCueState, snap: CountdownSnapshot): CountdownCueStep => {
  const base = snap.key === prev.key ? prev : freshFor(snap.key);
  if (snap.key === null || snap.stage === "idle") {
    // 카운트다운이 끊겼다: 이 판의 go 자격을 잃는다(낸 숫자 기록은 남겨 같은 숫자가 겹치지 않게)
    return settle(prev, { ...base, counting: false }, []);
  }
  const step = snap.stage === "countdown" ? onCountdown(base, snap.seconds) : onLive(base);
  return settle(prev, step.state, step.cues);
};
