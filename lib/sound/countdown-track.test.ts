import { describe, expect, it } from "vitest";
import type { CountdownCue } from "./countdown-cue";
import {
  batteryCountdownSnapshot,
  createCountdownCueTracker,
  duelCountdownSnapshot,
  quizCountdownSnapshot,
} from "./countdown-track";

const recorder = () => {
  const played: CountdownCue[] = [];
  const tracker = createCountdownCueTracker((cue) => played.push(cue));
  return { played, tracker };
};

describe("모드별 카운트다운 관찰값", () => {
  it("맞대결: round 가 판 구분, countdown → playing", () => {
    expect(duelCountdownSnapshot({ round: 2, phase: "countdown", seconds: 3 })).toEqual({ key: 2, stage: "countdown", seconds: 3 });
    expect(duelCountdownSnapshot({ round: 2, phase: "playing", seconds: 0 })).toEqual({ key: 2, stage: "live", seconds: 0 });
    for (const phase of ["lobby", "between", "finished", "ready"]) {
      expect(duelCountdownSnapshot({ round: 2, phase, seconds: 0 }).stage).toBe("idle");
    }
  });

  it("배터리: game 번호가 판 구분, 관전·결과·대기는 idle", () => {
    expect(batteryCountdownSnapshot({ game: 4, phase: "countdown", seconds: 2 })).toEqual({ key: 4, stage: "countdown", seconds: 2 });
    expect(batteryCountdownSnapshot({ game: 4, phase: "playing", seconds: 0 }).stage).toBe("live");
    for (const phase of ["watching", "finished", "hostLeft", "waiting"]) {
      expect(batteryCountdownSnapshot({ game: 4, phase, seconds: 2 }).stage).toBe("idle");
    }
    expect(batteryCountdownSnapshot({ game: null, phase: "countdown", seconds: 2 }).key).toBeNull();
  });

  it("퀴즈: question·reveal 은 경기 중(live), finished 는 idle", () => {
    expect(quizCountdownSnapshot({ game: 1, phase: "countdown", seconds: 3 })).toEqual({ key: 1, stage: "countdown", seconds: 3 });
    expect(quizCountdownSnapshot({ game: 1, phase: "question", seconds: 1 }).stage).toBe("live");
    expect(quizCountdownSnapshot({ game: 1, phase: "reveal", seconds: 1 }).stage).toBe("live");
    expect(quizCountdownSnapshot({ game: 1, phase: "finished", seconds: 1 }).stage).toBe("idle");
  });
});

describe("카운트다운 소리 추적기", () => {
  it("리렌더·틱마다 같은 값을 여러 번 봐도 한 번씩만 낸다", () => {
    const { played, tracker } = recorder();
    for (const s of [3, 3, 3, 2, 2, 1, 1, 1]) tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: s }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 0 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "playing", seconds: 0 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "playing", seconds: 0 }));
    expect(played).toEqual([3, 2, 1, "go"]);
  });

  it("처음부터 경기 중(늦은 합류·새로고침)이면 아무것도 내지 않는다", () => {
    const { played, tracker } = recorder();
    tracker.observe(batteryCountdownSnapshot({ game: 3, phase: "playing", seconds: 0 }));
    tracker.observe(batteryCountdownSnapshot({ game: 3, phase: "playing", seconds: 0 }));
    expect(played).toEqual([]);
  });

  it("2부터 보이면 지나간 3 을 몰아 내지 않는다", () => {
    const { played, tracker } = recorder();
    tracker.observe(quizCountdownSnapshot({ game: 1, phase: "countdown", seconds: 2 }));
    tracker.observe(quizCountdownSnapshot({ game: 1, phase: "countdown", seconds: 1 }));
    tracker.observe(quizCountdownSnapshot({ game: 1, phase: "question", seconds: 1 }));
    expect(played).toEqual([2, 1, "go"]);
  });

  it("퀴즈: 문제 사이 reveal ↔ question 을 오가도 다시 울리지 않는다", () => {
    const { played, tracker } = recorder();
    for (const s of [3, 2, 1]) tracker.observe(quizCountdownSnapshot({ game: 1, phase: "countdown", seconds: s }));
    for (const phase of ["question", "reveal", "question", "reveal", "question"]) tracker.observe(quizCountdownSnapshot({ game: 1, phase, seconds: 1 }));
    tracker.observe(quizCountdownSnapshot({ game: 1, phase: "finished", seconds: 1 }));
    expect(played).toEqual([3, 2, 1, "go"]);
  });

  it("새 판(재대결·다시 하기·새 라운드)에서는 다시 처음부터 낸다", () => {
    const { played, tracker } = recorder();
    const run = (game: number) => {
      for (const s of [3, 2, 1]) tracker.observe(batteryCountdownSnapshot({ game, phase: "countdown", seconds: s }));
      tracker.observe(batteryCountdownSnapshot({ game, phase: "playing", seconds: 0 }));
      tracker.observe(batteryCountdownSnapshot({ game, phase: "finished", seconds: 0 }));
    };
    run(1);
    run(2);
    expect(played).toEqual([3, 2, 1, "go", 3, 2, 1, "go"]);
  });

  it("카운트다운 중 취소(대기실·결과로)되면 go 를 내지 않는다", () => {
    const { played, tracker } = recorder();
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 2 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "lobby", seconds: 0 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "playing", seconds: 0 }));
    expect(played).toEqual([2]);
  });

  it("맞대결 동시 start 로 같은 라운드의 시작 시각이 밀려 숫자가 다시 커져도 겹쳐 내지 않는다", () => {
    const { played, tracker } = recorder();
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 3 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 2 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 3 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 2 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 1 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "playing", seconds: 0 }));
    expect(played).toEqual([3, 2, 1, "go"]);
  });

  it("재생기가 예외를 던져도 추적은 계속되고 다음 cue 를 낸다", () => {
    const played: CountdownCue[] = [];
    let first = true;
    const tracker = createCountdownCueTracker((cue) => {
      if (first) {
        first = false;
        throw new Error("audio");
      }
      played.push(cue);
    });
    expect(() => tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 3 }))).not.toThrow();
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 3 }));
    tracker.observe(duelCountdownSnapshot({ round: 1, phase: "countdown", seconds: 2 }));
    expect(played).toEqual([2]);
  });
});
