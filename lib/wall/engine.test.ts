import { describe, expect, it } from "vitest";
import { countJamo } from "@/lib/hangul";
import { BOSS_WALLS, NORMAL_WALLS } from "./data";
import {
  CRASH_FEEDBACK_MS,
  FINAL_CRASH_MS,
  MAX_HEARTS,
  PASS_TRANSITION_MS,
  SCORE,
  SKIP_LOCK_MS,
  TIMING,
  canSkipCrash,
  clampDt,
  comboMultiplier,
  createWallGame,
  difficultyFor,
  isBossWall,
  passScore,
  skipCrash,
  speedFactor,
  submitText,
  tick,
  timeLimitMs,
  timingBonus,
  timingProfile,
  wallProgress,
  type WallGameState,
} from "./engine";
import { createRng } from "./rng";

const rng = () => createRng(1234);

const answerOf = (s: WallGameState) => s.wall.question.answer;
const wrongOf = (s: WallGameState) => s.wall.question.options.find((o) => o !== s.wall.question.answer) ?? "";

/** dt 상한(100ms)이 있으므로 100ms 이하로 나눠 흘린다 */
const advance = (s: WallGameState, ms: number, r = rng()) => {
  let out = s;
  for (let left = ms; left > 0; left -= 100) out = tick(out, Math.min(100, left), r);
  return out;
};

/** 지금 벽을 바로 통과하고 다음 벽까지 넘긴다 */
const passNow = (s: WallGameState, r = rng()) => advance(submitText(s, answerOf(s)), PASS_TRANSITION_MS, r);

describe("dt 상한", () => {
  it("0~100ms 로 자른다(백그라운드 복귀·리사이즈 순간이동 방지)", () => {
    expect(clampDt(16)).toBe(16);
    expect(clampDt(-5)).toBe(0);
    expect(clampDt(5000)).toBe(100);
    expect(clampDt(Number.NaN)).toBe(0);
  });
});

describe("난이도 곡선", () => {
  it("1~3벽은 워밍업(difficulty 1, 여유 배율)", () => {
    for (const n of [1, 2, 3]) expect(difficultyFor(n)).toBe(1);
    expect(speedFactor(1)).toBeCloseTo(TIMING.warmupSlack);
    expect(speedFactor(3)).toBeGreaterThan(speedFactor(4));
  });
  it("5벽마다 한 단계씩 빨라진다", () => {
    expect(difficultyFor(5)).toBe(1);
    expect(difficultyFor(6)).toBe(2);
    expect(difficultyFor(11)).toBe(3);
    expect(speedFactor(6)).toBeLessThan(speedFactor(5));
    expect(speedFactor(11)).toBeLessThan(speedFactor(6));
  });
  it("공정한 하한: 아무리 오래 가도 배율이 하한 아래로 내려가지 않는다", () => {
    expect(speedFactor(500)).toBeCloseTo(TIMING.minFactor);
    expect(speedFactor(10_000)).toBeCloseTo(TIMING.minFactor);
  });
  it("10벽마다 보스", () => {
    expect([10, 20, 30].every(isBossWall)).toBe(true);
    expect([0, 1, 9, 11, 15].some(isBossWall)).toBe(false);
  });
});

describe("제한시간 = 판단시간 + 자모수 × 자모당 시간", () => {
  it("PC 기본 계산(워밍업이 끝난 4벽)", () => {
    const { decisionMs, perJamoMs } = timingProfile("pc");
    expect(timeLimitMs({ wallNo: 4, jamo: 5, device: "pc", boss: false, mode: "normal" })).toBe(decisionMs + 5 * perJamoMs);
  });
  it("모바일은 자모당 +40%, 판단 +350ms", () => {
    const pc = timingProfile("pc");
    const mobile = timingProfile("mobile");
    expect(mobile.perJamoMs).toBeCloseTo(pc.perJamoMs * 1.4);
    expect(mobile.decisionMs).toBe(pc.decisionMs + 350);
    expect(timeLimitMs({ wallNo: 4, jamo: 5, device: "mobile", boss: false, mode: "normal" })).toBeGreaterThan(
      timeLimitMs({ wallNo: 4, jamo: 5, device: "pc", boss: false, mode: "normal" }),
    );
  });
  it("긴 외래어일수록 시간이 늘어난다", () => {
    const short = timeLimitMs({ wallNo: 4, jamo: countJamo("잼"), device: "pc", boss: false, mode: "normal" });
    const long = timeLimitMs({ wallNo: 4, jamo: countJamo("엘리베이터"), device: "pc", boss: false, mode: "normal" });
    expect(long).toBeGreaterThan(short);
  });
  it("보스 벽은 판단 시간을 더 준다", () => {
    expect(timeLimitMs({ wallNo: 10, jamo: 5, device: "pc", boss: true, mode: "normal" })).toBeGreaterThan(
      timeLimitMs({ wallNo: 10, jamo: 5, device: "pc", boss: false, mode: "normal" }),
    );
  });
  it("하한 시간 아래로는 내려가지 않는다", () => {
    expect(timeLimitMs({ wallNo: 999, jamo: 1, device: "pc", boss: false, mode: "normal" })).toBe(TIMING.minLimitMs.pc);
    expect(timeLimitMs({ wallNo: 999, jamo: 1, device: "mobile", boss: false, mode: "normal" })).toBe(TIMING.minLimitMs.mobile);
  });
  it("틀린 벽 다시 도전은 1.35배 느리다", () => {
    const base = timeLimitMs({ wallNo: 4, jamo: 5, device: "pc", boss: false, mode: "normal" });
    expect(timeLimitMs({ wallNo: 4, jamo: 5, device: "pc", boss: false, mode: "retry" })).toBe(Math.round(base * 1.35));
  });
});

describe("점수", () => {
  it("콤보 배수는 1 부터 0.1 씩, 상한 2.0", () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(2)).toBeCloseTo(1.1);
    expect(comboMultiplier(11)).toBe(2);
    expect(comboMultiplier(99)).toBe(2);
    expect(comboMultiplier(0)).toBe(1);
  });
  it("진행도 45% 이하 쾌속, 85% 이상 아슬아슬, 그 사이는 보너스 없음", () => {
    expect(timingBonus(0.2)).toEqual({ kind: "fast", bonus: SCORE.fastBonus });
    expect(timingBonus(0.45)).toEqual({ kind: "fast", bonus: SCORE.fastBonus });
    expect(timingBonus(0.6)).toEqual({ kind: null, bonus: 0 });
    expect(timingBonus(0.85)).toEqual({ kind: "close", bonus: SCORE.closeBonus });
  });
  it("기본점 × 콤보 배수 + 타이밍 보너스", () => {
    expect(passScore({ boss: false, combo: 1, progress: 0.6 })).toEqual({ points: 100, timing: null });
    expect(passScore({ boss: false, combo: 11, progress: 0.3 })).toEqual({ points: 200 + SCORE.fastBonus, timing: "fast" });
    expect(passScore({ boss: true, combo: 1, progress: 0.9 })).toEqual({ points: SCORE.bossBase + SCORE.closeBonus, timing: "close" });
  });
});

describe("게임 진행", () => {
  it("시작: 하트 3, 점수 0, 1번 벽, 문은 선택지를 섞은 것", () => {
    const s = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    expect(s.phase).toBe("playing");
    expect(s.hearts).toBe(MAX_HEARTS);
    expect(s.score).toBe(0);
    expect(s.wall.number).toBe(1);
    expect([...s.wall.doors].sort()).toEqual([...s.wall.question.options].sort());
    expect(s.wall.question.boss).toBe(false);
  });

  it("분류 팩을 고르면 그 분류 벽만 나온다", () => {
    let s = createWallGame({ pack: "loanword", device: "pc", mode: "normal", rng: rng() });
    for (let i = 0; i < 25; i++) {
      expect(s.wall.question.category).toBe("loanword");
      s = passNow(s);
    }
  });

  it("바른 문을 치면 통과 → 히트스톱·찢어짐 뒤 다음 벽", () => {
    const s0 = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    const s1 = submitText(s0, answerOf(s0));
    expect(s1.phase).toBe("passing");
    expect(s1.combo).toBe(1);
    expect(s1.cleared).toBe(1);
    expect(s1.score).toBeGreaterThan(0);
    expect(s1.lastPass?.doorIndex).toBe(s0.wall.doors.indexOf(answerOf(s0)));
    expect(s1.version).toBeGreaterThan(s0.version);
    const s2 = advance(s1, PASS_TRANSITION_MS - 1);
    expect(s2.phase).toBe("passing");
    const s3 = tick(s2, 1, rng());
    expect(s3.phase).toBe("playing");
    expect(s3.wall.number).toBe(2);
    expect(s3.wall.serial).not.toBe(s0.wall.serial);
  });

  it("미완성·어느 문과도 다른 입력은 아무 일도 없다", () => {
    const s0 = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    expect(submitText(s0, "가나다라마")).toBe(s0);
    expect(submitText(s0, "")).toBe(s0);
  });

  it("틀린 문을 치면 충돌: 하트 -1, 콤보 0, 복습 목록에 추가, 2초 피드백", () => {
    let s = passNow(createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() }));
    const q = s.wall.question;
    s = submitText(s, wrongOf(s));
    expect(s.phase).toBe("crashing");
    expect(s.hearts).toBe(MAX_HEARTS - 1);
    expect(s.combo).toBe(0);
    expect(s.missed).toEqual([q]);
    expect(s.crash).toMatchObject({ typed: wrongOf({ ...s, wall: { ...s.wall } }), final: false, durationMs: CRASH_FEEDBACK_MS });
    const later = advance(s, CRASH_FEEDBACK_MS);
    expect(later.phase).toBe("playing");
    expect(later.wall.number).toBe(3);
  });

  it("시간이 다 되면 충돌(친 표기 없음)", () => {
    const s0 = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    let s = s0;
    // 100ms 상한이 있으므로 여러 번 나눠 흘린다
    while (s.phase === "playing") s = tick(s, 100, rng());
    expect(s.phase).toBe("crashing");
    expect(s.crash?.typed).toBeNull();
    expect(s.hearts).toBe(MAX_HEARTS - 1);
  });

  it("한 프레임 dt 가 커도 100ms 만 흐른다", () => {
    const s0 = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    const s1 = tick(s0, 60_000, rng());
    expect(s1.wall.elapsedMs).toBe(100);
    expect(s1.phase).toBe("playing");
  });

  it("진행도는 0~1", () => {
    const s0 = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    expect(wallProgress(s0.wall)).toBe(0);
    expect(wallProgress({ ...s0.wall, elapsedMs: s0.wall.limitMs * 2 })).toBe(1);
  });

  it("tick 은 이산 이벤트가 없으면 version 을 올리지 않는다(프레임마다 setState 하지 않게)", () => {
    const s0 = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    expect(tick(s0, 16, rng()).version).toBe(s0.version);
  });
});

describe("충돌 스킵 잠금", () => {
  const crashed = () => {
    const s = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    return submitText(s, wrongOf(s));
  };
  it("480ms 안에는 스킵하지 않는다", () => {
    const s = advance(crashed(), SKIP_LOCK_MS - 1);
    expect(canSkipCrash(s)).toBe(false);
    expect(skipCrash(s, rng())).toBe(s);
  });
  it("잠금이 풀리면 바로 다음 벽", () => {
    let s = crashed();
    for (let t = 0; t < SKIP_LOCK_MS; t += 80) s = tick(s, 80, rng());
    expect(canSkipCrash(s)).toBe(true);
    const next = skipCrash(s, rng());
    expect(next.phase).toBe("playing");
    expect(next.wall.number).toBe(2);
  });
  it("충돌 중이 아니면 스킵할 것이 없다", () => {
    const s = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    expect(canSkipCrash(s)).toBe(false);
  });
});

describe("마지막 하트", () => {
  it("하트가 0 이 되면 0.5초 짧은 충돌 뒤 게임 오버, 스킵 없음", () => {
    let s = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    for (let i = 0; i < 2; i++) {
      s = submitText(s, wrongOf(s));
      s = advance(s, CRASH_FEEDBACK_MS);
    }
    s = submitText(s, wrongOf(s));
    expect(s.hearts).toBe(0);
    expect(s.crash).toMatchObject({ final: true, durationMs: FINAL_CRASH_MS });
    for (let t = 0; t < SKIP_LOCK_MS; t += 100) s = tick(s, 100, rng());
    expect(canSkipCrash(s)).toBe(false);
    expect(s.phase).toBe("over");
    expect(s.missed).toHaveLength(3);
  });
  it("게임 오버 뒤에는 입력도 시간도 무시", () => {
    let s = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    for (let i = 0; i < 3; i++) {
      s = submitText(s, wrongOf(s));
      for (let t = 0; t < CRASH_FEEDBACK_MS; t += 100) s = tick(s, 100, rng());
    }
    expect(s.phase).toBe("over");
    expect(tick(s, 100, rng())).toBe(s);
    expect(submitText(s, answerOf(s))).toBe(s);
  });
});

describe("보스 벽", () => {
  const toWall = (target: number, wrongAt: number[] = []) => {
    let s = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    while (s.wall.number < target) {
      if (wrongAt.includes(s.wall.number)) {
        s = submitText(s, wrongOf(s));
        s = advance(s, CRASH_FEEDBACK_MS);
      } else s = passNow(s);
    }
    return s;
  };

  it("10번째 벽은 3지선다 보스", () => {
    const s = toWall(10);
    expect(s.wall.question.boss).toBe(true);
    expect(s.wall.doors).toHaveLength(3);
    expect(toWall(9).wall.question.boss).toBe(false);
  });

  it("하트가 모자라면 보스 통과로 1 회복", () => {
    const s = toWall(10, [4]);
    expect(s.hearts).toBe(2);
    const after = submitText(s, answerOf(s));
    expect(after.hearts).toBe(3);
    expect(after.lastPass).toMatchObject({ boss: true, healed: true, heartBonus: 0 });
  });

  it("하트가 가득이면 대신 보너스 +150", () => {
    const s = toWall(10);
    const before = s.score;
    const after = submitText(s, answerOf(s));
    const { points } = passScore({ boss: true, combo: after.combo, progress: 0 });
    expect(after.hearts).toBe(3);
    expect(after.score - before).toBe(points + SCORE.fullHeartBonus);
    expect(after.lastPass).toMatchObject({ healed: false, heartBonus: SCORE.fullHeartBonus });
  });

  it("보스 돌파 수를 센다", () => {
    const s = toWall(10);
    expect(s.bossCleared).toBe(0);
    expect(submitText(s, answerOf(s)).bossCleared).toBe(1);
    expect(submitText(s, wrongOf(s)).bossCleared).toBe(0);
  });

  it("최대 콤보·통과 벽 수를 센다", () => {
    const s = toWall(8, [5]);
    expect(s.cleared).toBe(6);
    expect(s.maxCombo).toBe(4);
    expect(s.combo).toBe(2);
  });
});

describe("틀린 벽만 다시 도전", () => {
  const missed = [NORMAL_WALLS[0], NORMAL_WALLS[5], BOSS_WALLS[0]];

  it("주어진 벽만, 하트를 잃지 않고, 1.35배 느리게", () => {
    let s = createWallGame({ pack: "all", device: "pc", mode: "retry", rng: rng(), questions: missed });
    const seen = new Set<string>();
    const normal = createWallGame({ pack: "all", device: "pc", mode: "normal", rng: rng() });
    expect(s.wall.limitMs).toBeGreaterThan(
      timeLimitMs({ wallNo: s.wall.number, jamo: countJamo(s.wall.question.answer), device: "pc", boss: s.wall.question.boss, mode: "normal" }),
    );
    expect(normal.mode).toBe("normal");
    seen.add(s.wall.question.id);
    s = submitText(s, wrongOf(s));
    expect(s.hearts).toBe(MAX_HEARTS);
    s = advance(s, CRASH_FEEDBACK_MS);
    seen.add(s.wall.question.id);
    s = passNow(s);
    seen.add(s.wall.question.id);
    s = passNow(s);
    expect(seen).toEqual(new Set(missed.map((q) => q.id)));
    expect(s.phase).toBe("over");
    expect(s.missed).toHaveLength(1);
  });

  it("보스였던 벽은 다시 도전에서도 3지선다", () => {
    let s = createWallGame({ pack: "all", device: "pc", mode: "retry", rng: rng(), questions: [BOSS_WALLS[1]] });
    expect(s.wall.doors).toHaveLength(3);
    s = passNow(s);
    expect(s.phase).toBe("over");
  });

  it("다시 도전할 벽이 없으면 바로 끝난 상태", () => {
    const s = createWallGame({ pack: "all", device: "pc", mode: "retry", rng: rng(), questions: [] });
    expect(s.phase).toBe("over");
  });
});

describe("문제 순서", () => {
  it("한 판 안에서 팩을 다 쓸 때까지 같은 일반 벽이 다시 나오지 않는다", () => {
    let s = createWallGame({ pack: "standard", device: "pc", mode: "normal", rng: rng() });
    const ids: string[] = [];
    for (let i = 0; i < 40; i++) {
      if (!s.wall.question.boss) ids.push(s.wall.question.id);
      s = passNow(s);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
});
