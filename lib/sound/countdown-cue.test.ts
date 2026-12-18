import { describe, expect, it } from "vitest";
import {
  INITIAL_COUNTDOWN_CUE_STATE,
  stepCountdownCue,
  type CountdownCue,
  type CountdownCueState,
  type CountdownSnapshot,
} from "./countdown-cue";

/** 관찰값을 차례로 넣어 나온 cue 를 모두 모은다 */
const run = (snapshots: CountdownSnapshot[], from: CountdownCueState = INITIAL_COUNTDOWN_CUE_STATE) => {
  let state = from;
  const cues: CountdownCue[] = [];
  for (const snap of snapshots) {
    const step = stepCountdownCue(state, snap);
    state = step.state;
    cues.push(...step.cues);
  }
  return { state, cues };
};

const cd = (key: string | number, seconds: number): CountdownSnapshot => ({ key, stage: "countdown", seconds });
const live = (key: string | number): CountdownSnapshot => ({ key, stage: "live", seconds: 0 });
const idle = (key: string | number | null = null): CountdownSnapshot => ({ key, stage: "idle", seconds: 0 });

describe("카운트다운 효과음 트리거(순수 상태 전이)", () => {
  it("3 → 2 → 1 → 경기 시작으로 넘어가면 3·2·1·go 를 한 번씩 낸다", () => {
    expect(run([cd(1, 3), cd(1, 2), cd(1, 1), live(1)]).cues).toEqual([3, 2, 1, "go"]);
  });

  it("같은 초가 여러 번 관찰돼도(리렌더·타이머 틱) 한 번만 낸다", () => {
    expect(run([cd(1, 3), cd(1, 3), cd(1, 3), cd(1, 2), cd(1, 2), cd(1, 1), cd(1, 1), live(1), live(1), live(1)]).cues).toEqual([
      3,
      2,
      1,
      "go",
    ]);
  });

  it("화면이 카운트다운 중에 0초(\"시작!\")를 보여 주면 그때 go 를 내고, 경기로 넘어가도 다시 내지 않는다", () => {
    expect(run([cd(1, 3), cd(1, 2), cd(1, 1), cd(1, 0), cd(1, 0), live(1), live(1)]).cues).toEqual([3, 2, 1, "go"]);
  });

  it("처음부터 경기 중(늦은 합류·새로고침)이면 아무 소리도 내지 않는다", () => {
    expect(run([live(1), live(1), live(1)]).cues).toEqual([]);
  });

  it("처음 관찰이 카운트다운 0초면(이미 끝나 가는 중) go 를 내지 않는다", () => {
    expect(run([cd(1, 0), live(1)]).cues).toEqual([]);
  });

  it("2 부터 보이면 지나간 3 은 몰아 내지 않고 2 → 1 → go 만 낸다", () => {
    expect(run([cd(1, 2), cd(1, 1), live(1)]).cues).toEqual([2, 1, "go"]);
  });

  it("탭이 멈췄다가 숫자를 건너뛰면 지금 보이는 숫자만 낸다", () => {
    expect(run([cd(1, 3), cd(1, 1), live(1)]).cues).toEqual([3, 1, "go"]);
  });

  it("1 을 못 보고 바로 경기로 넘어가도 go 는 낸다", () => {
    expect(run([cd(1, 3), cd(1, 2), live(1)]).cues).toEqual([3, 2, "go"]);
  });

  it("3 보다 큰 초는 소리 없이 기다리다 3 부터 낸다", () => {
    expect(run([cd(1, 5), cd(1, 4), cd(1, 3), cd(1, 2), cd(1, 1), live(1)]).cues).toEqual([3, 2, 1, "go"]);
  });

  it("같은 판에서 시작 시각이 뒤로 밀려 숫자가 다시 커져도 이미 낸 숫자는 다시 내지 않는다(동시 start)", () => {
    expect(run([cd(1, 3), cd(1, 2), cd(1, 3), cd(1, 2), cd(1, 1), live(1)]).cues).toEqual([3, 2, 1, "go"]);
  });

  it("새 판(키 변경)이 시작되면 처음부터 다시 3·2·1·go 를 낸다", () => {
    const first = run([cd(1, 3), cd(1, 2), cd(1, 1), live(1), idle(1)]);
    expect(first.cues).toEqual([3, 2, 1, "go"]);
    expect(run([cd(2, 3), cd(2, 2), cd(2, 1), live(2)], first.state).cues).toEqual([3, 2, 1, "go"]);
  });

  it("경기 중에 바로 다음 판 카운트다운으로 키가 바뀌어도 새로 낸다", () => {
    const first = run([cd(1, 3), cd(1, 2), cd(1, 1), live(1)]);
    expect(run([cd(2, 3), cd(2, 2), cd(2, 1), live(2)], first.state).cues).toEqual([3, 2, 1, "go"]);
  });

  it("다음 판 키로 바뀌었는데 이미 경기 중이면(늦게 받음) go 를 내지 않는다", () => {
    const first = run([cd(1, 3), cd(1, 2), cd(1, 1), live(1)]);
    expect(run([live(2)], first.state).cues).toEqual([]);
  });

  it("카운트다운 도중 대기실·결과 등으로 빠지면 go 를 내지 않는다", () => {
    expect(run([cd(1, 3), cd(1, 2), idle(1), live(1)]).cues).toEqual([3, 2]);
  });

  it("카운트다운 도중 게임이 사라지면(키 null) go 를 내지 않는다", () => {
    expect(run([cd(1, 3), cd(1, 2), idle(null)]).cues).toEqual([3, 2]);
  });

  it("카운트다운 도중 다른 키의 경기 화면으로 바뀌어도 go 를 내지 않는다", () => {
    expect(run([cd(1, 3), cd(1, 2), live(2)]).cues).toEqual([3, 2]);
  });

  it("go 를 낸 뒤 같은 키에서 경기 ↔ 다른 단계를 오가도(퀴즈 문제 ↔ 정답 공개) 다시 내지 않는다", () => {
    expect(run([cd(7, 3), cd(7, 2), cd(7, 1), live(7), live(7), idle(7), live(7)]).cues).toEqual([3, 2, 1, "go"]);
  });

  it("키가 null 이면 카운트다운 단계라도 소리를 내지 않는다", () => {
    expect(run([{ key: null, stage: "countdown", seconds: 3 }]).cues).toEqual([]);
  });

  it("숫자가 아닌 초(NaN·무한대)는 무시한다", () => {
    expect(run([cd(1, Number.NaN), cd(1, Number.POSITIVE_INFINITY), cd(1, 2), live(1)]).cues).toEqual([2, "go"]);
  });

  it("소수 초는 올림해서 화면 숫자와 맞춘다", () => {
    expect(run([cd(1, 2.9), cd(1, 1.2), live(1)]).cues).toEqual([3, 2, "go"]);
  });

  it("바뀐 게 없으면 같은 상태 객체를 돌려준다(불필요한 갱신 없음)", () => {
    const a = stepCountdownCue(INITIAL_COUNTDOWN_CUE_STATE, cd(1, 3)).state;
    expect(stepCountdownCue(a, cd(1, 3)).state).toBe(a);
  });
});
