import { describe, expect, it } from "vitest";
import type { PresenceMeta } from "@/lib/duel/protocol";
import { QUIZ_MIN_ACTIVE_PLAYERS, QUIZ_MIN_START_PLAYERS } from "./config";
import {
  COUNTDOWN_MS,
  QUESTION_MS,
  REVEAL_MULTI_MS,
  REVEAL_SKIP_LOCK_MS,
  REVEAL_SOLO_SOLVED_MS,
  advanceQuizGame,
  advanceReveal,
  canSkipReveal,
  isRevealAutoAdvance,
  isRevealCopyToContinue,
  nextTransitionDelayMs,
  revealSkipButtonLabel,
  submitCopyAnswer,
  createQuizGame,
  dropQuizLeavers,
  isSoloQuizGame,
  submitAnswer,
  type QuizGame,
} from "./engine";
import { buildQuizStart, canStartQuiz, createQuizRoomState, isQuizSpectator, quizRoomReducer, type QuizRoomState } from "./room";
import {
  quizPlayerGridClass,
  quizSoloHeadline,
  quizSoloRematchLabel,
  quizSoloSummary,
  quizSolvedLabel,
  quizStartLabel,
  quizTimeoutLabel,
  quizWaitingHint,
} from "./view";

const member = (id: string, joinedAt: number): PresenceMeta => ({
  playerId: id,
  nickname: id,
  ready: false,
  round: 0,
  character: "mieum",
  joinedAt,
});

const roomWith = (meId: string, ids: readonly string[]): QuizRoomState =>
  quizRoomReducer(createQuizRoomState(meId), {
    type: "presence",
    members: ids.map((id, i) => member(id, i + 1)),
    now: 100,
  });

const QUESTIONS = [
  { index: 0, word: "고진감래", meaning: "고생 끝에 즐거움이 찾아옴" },
  { index: 1, word: "일석이조", meaning: "한 가지 일로 두 가지 이득" },
  { index: 2, word: "전화위복", meaning: "재앙이 바뀌어 복이 됨" },
];

const gameOf = (ids: readonly string[]): QuizGame =>
  advanceQuizGame(
    createQuizGame({
      game: 1,
      hostId: ids[0],
      roster: ids.map((id) => ({ id, nickname: id, character: "mieum" })),
      questions: QUESTIONS,
      now: 0,
    }),
    COUNTDOWN_MS,
  );

describe("인원 규칙 분리", () => {
  it("시작 최소 인원은 1명, 경기 중 이탈 종료 기준은 2명", () => {
    expect(QUIZ_MIN_START_PLAYERS).toBe(1);
    expect(QUIZ_MIN_ACTIVE_PLAYERS).toBe(2);
  });
});

describe("혼자 시작 허용", () => {
  it("방장 혼자면 시작할 수 있고 시작 이벤트의 로스터는 1명이다", () => {
    const s = roomWith("a", ["a"]);
    expect(canStartQuiz(s)).toBe(true);
    const start = buildQuizStart(s, 1_000, 10, "normal", () => 0.3);
    expect(start).not.toBeNull();
    expect(start?.game.players.map((p) => p.id)).toEqual(["a"]);
    expect(start && isSoloQuizGame(start.game)).toBe(true);
  });

  it("아무도 없으면(presence 전) 시작할 수 없다", () => {
    const s = createQuizRoomState("a");
    expect(canStartQuiz(s)).toBe(false);
    expect(buildQuizStart(s, 1_000, 10)).toBeNull();
  });

  it("비방장은 시작할 수 없다", () => {
    const s = roomWith("b", ["a", "b"]);
    expect(canStartQuiz(s)).toBe(false);
    expect(buildQuizStart(s, 1_000, 10)).toBeNull();
  });

  it("2명 이상이면 기존처럼 시작할 수 있고 혼자 판이 아니다", () => {
    const s = roomWith("a", ["a", "b"]);
    expect(canStartQuiz(s)).toBe(true);
    const start = buildQuizStart(s, 1_000, 10, "normal", () => 0.3);
    expect(start?.game.players).toHaveLength(2);
    expect(start && isSoloQuizGame(start.game)).toBe(false);
  });
});

describe("시작 버튼 라벨·대기 안내", () => {
  it("1명이면 '혼자 시작하기', 2명 이상이면 '퀴즈 시작하기'", () => {
    expect(quizStartLabel(1)).toBe("혼자 시작하기");
    expect(quizStartLabel(0)).toBe("혼자 시작하기");
    expect(quizStartLabel(2)).toBe("퀴즈 시작하기");
    expect(quizStartLabel(4)).toBe("퀴즈 시작하기");
  });

  it("방장 혼자면 혼자서도 바로 시작할 수 있다고 안내한다", () => {
    expect(quizWaitingHint(1, true)).toBe("혼자서도 바로 시작할 수 있어요. 친구를 초대하면 함께 할 수 있어요.");
  });

  it("비방장 1명(방장 정보가 아직 안 온 경우 등)은 기다림 안내", () => {
    expect(quizWaitingHint(1, false)).toBe("방장이 게임을 시작하길 기다리는 중…");
  });

  it("0명이면 들어가는 중 안내", () => {
    expect(quizWaitingHint(0, false)).toBe("방에 들어가는 중…");
  });

  it("2명 이상은 기존 문구 그대로", () => {
    expect(quizWaitingHint(2, true)).toBe("모두 모였어요! 시작 버튼을 눌러 게임을 시작해요.");
    expect(quizWaitingHint(3, false)).toBe("방장이 게임을 시작하길 기다리는 중…");
  });

  it("어떤 문구에도 '1:1' 류 표현이 없다", () => {
    const all = [quizStartLabel(1), quizStartLabel(2), quizWaitingHint(1, true), quizWaitingHint(1, false)].join(" ");
    expect(all).not.toMatch(/1:1|1대1|일대일/);
  });
});

describe("이탈 종료 규칙", () => {
  it("혼자 시작한 판은 이탈 종료 규칙에 걸리지 않는다", () => {
    const g = gameOf(["a"]);
    // 방장 자신은 이탈 처리 대상이 아니고, 로스터 밖 id 는 무시된다
    expect(dropQuizLeavers(g, new Set(["a"]), 5_000)).toBe(g);
    expect(dropQuizLeavers(g, new Set(["zzz"]), 5_000)).toBe(g);
    expect(dropQuizLeavers(g, new Set(["a"]), 5_000).phase).toBe("question");
  });

  it("2명 판에서 1명이 나가면 기존처럼 경기를 끝낸다", () => {
    const dropped = dropQuizLeavers(gameOf(["a", "b"]), new Set(["b"]), 5_000);
    expect(dropped.phase).toBe("finished");
    expect(dropped.endedAt).toBe(5_000);
  });

  it("3명 판에서 1명이 나가면 2명이 남아 계속한다", () => {
    const dropped = dropQuizLeavers(gameOf(["a", "b", "c"]), new Set(["c"]), 5_000);
    expect(dropped.phase).toBe("question");
    expect(dropped.players.find((p) => p.id === "c")?.left).toBe(true);
  });

  it("3명 판에서 2명이 한꺼번에 나가면 끝낸다", () => {
    const dropped = dropQuizLeavers(gameOf(["a", "b", "c"]), new Set(["b", "c"]), 5_000);
    expect(dropped.phase).toBe("finished");
  });
});

describe("혼자 판 템포", () => {
  it("정답을 맞히면 바로 정답 공개(reveal)로 넘어간다", () => {
    const g = gameOf(["a"]);
    const res = submitAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 2_000);
    expect(res.kind).toBe("correct");
    if (res.kind !== "correct") return;
    expect(res.game.phase).toBe("reveal");
    expect(res.game.revealDurationMs).toBe(REVEAL_SOLO_SOLVED_MS);
    expect(res.game.records[0].solvedBy).toBe("a");
  });

  it("오답은 시간 초과 전까지 계속 시도할 수 있다", () => {
    let g = gameOf(["a"]);
    const wrong = submitAnswer(g, { playerId: "a", questionIndex: 0, text: "새옹지마" }, g.questionStartedAt + 1_000);
    expect(wrong.kind).toBe("wrong");
    if (wrong.kind !== "wrong") return;
    g = wrong.game;
    expect(g.phase).toBe("question");
    const right = submitAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + QUESTION_MS - 1);
    expect(right.kind).toBe("correct");
  });

  it("로스터 밖 늦은 입장자의 답은 무시된다(관전)", () => {
    const g = gameOf(["a"]);
    expect(submitAnswer(g, { playerId: "late", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 1_000).kind).toBe(
      "ignored",
    );
  });
});

describe("늦은 입장자 = 관전자", () => {
  it("진행 중인 판의 로스터에 없으면 관전자, 있으면 참가자", () => {
    const g = gameOf(["a"]);
    const late = { ...roomWith("late", ["a", "late"]), game: g };
    const host = { ...roomWith("a", ["a", "late"]), game: g };
    expect(isQuizSpectator(late)).toBe(true);
    expect(isQuizSpectator(host)).toBe(false);
  });

  it("게임이 없거나 끝났으면 관전자가 아니다", () => {
    expect(isQuizSpectator(roomWith("late", ["a", "late"]))).toBe(false);
    const finished = { ...gameOf(["a"]), phase: "finished" as const };
    expect(isQuizSpectator({ ...roomWith("late", ["a", "late"]), game: finished })).toBe(false);
  });
});

describe("혼자 판 진행 문구", () => {
  it("정답 공개: 혼자면 '정답!', 여럿이면 '이름 정답!'", () => {
    expect(quizSolvedLabel("준기", true)).toBe("정답!");
    expect(quizSolvedLabel("준기", false)).toBe("준기 정답!");
  });

  it("시간 초과: 혼자면 '시간 초과예요'(따라 치고 넘어감), 여럿이면 '아무도 못 맞혔어요'", () => {
    expect(quizTimeoutLabel(true)).toBe("시간 초과예요");
    expect(quizTimeoutLabel(false)).toBe("아무도 못 맞혔어요 · 다음 문제로 넘어가요");
  });

  it("참가자 스트립: 1명은 1열 가운데, 2·3·4명은 기존 배치", () => {
    expect(quizPlayerGridClass(1)).toContain("grid-cols-1");
    expect(quizPlayerGridClass(2)).toBe("grid-cols-2");
    expect(quizPlayerGridClass(3)).toBe("grid-cols-3");
    expect(quizPlayerGridClass(4)).toBe("grid-cols-2 sm:grid-cols-4");
  });
});

describe("혼자 판 결과 요약", () => {
  const finishedSolo = (solved: readonly (number | null)[]): QuizGame => {
    const base = gameOf(["a"]);
    const records = QUESTIONS.map((q, i) => {
      const ms = solved[i] ?? null;
      return {
        index: q.index,
        word: q.word,
        meaning: q.meaning,
        solvedBy: ms === null ? null : "a",
        hanja: "",
        eumhun: null,
        points: ms === null ? (0 as const) : ms < 5_000 ? (3 as const) : (2 as const),
        elapsedMs: ms,
        solvedAt: ms,
      };
    });
    const solvedMs = solved.filter((v): v is number => v !== null);
    return {
      ...base,
      phase: "finished",
      endedAt: 99_000,
      records,
      players: base.players.map((p) => ({
        ...p,
        score: records.reduce((sum, r) => sum + r.points, 0),
        noHintCount: records.filter((r) => r.points === 3).length,
        correctCount: solvedMs.length,
        totalCorrectElapsedMs: solvedMs.reduce((a, b) => a + b, 0),
      })),
    };
  };

  it("맞힌 개수·점수·노힌트·평균 시간을 기록과 내 정보로 계산한다", () => {
    const summary = quizSoloSummary(finishedSolo([2_000, 6_000, null]));
    expect(summary).toEqual({
      playerId: "a",
      total: 3,
      correct: 2,
      missed: 1,
      score: 5,
      noHintCount: 1,
      avgElapsedMs: 4_000,
    });
  });

  it("하나도 못 맞히면 평균 시간은 null", () => {
    const summary = quizSoloSummary(finishedSolo([null, null, null]));
    expect(summary?.correct).toBe(0);
    expect(summary?.avgElapsedMs).toBeNull();
  });

  it("플레이어가 없으면 null", () => {
    expect(quizSoloSummary({ ...gameOf(["a"]), players: [] })).toBeNull();
  });

  it("제목: 일부 정답 / 모두 정답 / 하나도 못 맞힘", () => {
    expect(quizSoloHeadline({ total: 10, correct: 7 })).toBe("10문제 중 7문제 정답!");
    expect(quizSoloHeadline({ total: 10, correct: 10 })).toBe("10문제 모두 정답!");
    expect(quizSoloHeadline({ total: 10, correct: 0 })).toBe("아쉬워요! 다시 도전해 봐요");
  });

  it("다시 하기 라벨: 지금 대기 인원 1명이면 '다시 도전하기', 친구가 들어왔으면 함께 하기", () => {
    expect(quizSoloRematchLabel(1)).toBe("다시 도전하기");
    expect(quizSoloRematchLabel(2)).toBe("친구와 함께 다시 하기");
  });
});

describe("정답 공개 체류 시간", () => {
  it("여럿 판은 정답·시간 초과 모두 3초 자동 진행", () => {
    const g = gameOf(["a", "b"]);
    const solved = submitAnswer(g, { playerId: "b", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 1_000);
    if (solved.kind !== "correct") throw new Error("정답이어야 함");
    expect(solved.game.revealDurationMs).toBe(REVEAL_MULTI_MS);
    expect(isRevealAutoAdvance(solved.game)).toBe(true);
    const timedOut = advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
    expect(timedOut.revealDurationMs).toBe(REVEAL_MULTI_MS);
    expect(isRevealCopyToContinue(timedOut)).toBe(false);
    expect(isRevealAutoAdvance(timedOut)).toBe(true);
  });

  it("여럿 판은 직접 넘기기를 허용하지 않는다", () => {
    const g = gameOf(["a", "b"]);
    const timedOut = advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
    expect(canSkipReveal(timedOut, timedOut.revealStartedAt! + 2_000)).toBe(false);
    expect(advanceReveal(timedOut, timedOut.revealStartedAt! + 2_000, 0)).toBeNull();
  });
});

describe("혼자 판 정답: 4초 자동 진행 + 0.5초 뒤 넘기기", () => {
  const solvedSolo = () => {
    const g = gameOf(["a"]);
    const res = submitAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 2_000);
    if (res.kind !== "correct") throw new Error("정답이어야 함");
    return res.game;
  };

  it("4초가 지나면 자동으로 다음 문제", () => {
    const g = solvedSolo();
    expect(isRevealAutoAdvance(g)).toBe(true);
    expect(nextTransitionDelayMs(g, g.revealStartedAt!)).toBe(REVEAL_SOLO_SOLVED_MS);
    expect(advanceQuizGame(g, g.revealStartedAt! + REVEAL_SOLO_SOLVED_MS - 1).phase).toBe("reveal");
    expect(advanceQuizGame(g, g.revealStartedAt! + REVEAL_SOLO_SOLVED_MS).questionIndex).toBe(1);
  });

  it("0.5초 잠금 전에는 넘길 수 없고, 뒤에는 바로 넘어간다", () => {
    const g = solvedSolo();
    const t = g.revealStartedAt!;
    expect(canSkipReveal(g, t + REVEAL_SKIP_LOCK_MS - 1)).toBe(false);
    expect(advanceReveal(g, t + REVEAL_SKIP_LOCK_MS - 1, 0)).toBeNull();
    expect(canSkipReveal(g, t + REVEAL_SKIP_LOCK_MS)).toBe(true);
    const next = advanceReveal(g, t + 1_200, 0);
    expect(next?.phase).toBe("question");
    expect(next?.questionIndex).toBe(1);
    expect(next?.questionStartedAt).toBe(t + 1_200);
    expect(next?.revealStartedAt).toBeNull();
    expect(next && next.version > g.version).toBe(true);
  });

  it("문제 번호가 다르면(이미 넘어감) 아무것도 하지 않아 두 문제를 건너뛰지 않는다", () => {
    const g = solvedSolo();
    const t = g.revealStartedAt! + 1_000;
    const next = advanceReveal(g, t, 0);
    expect(next).not.toBeNull();
    expect(advanceReveal(g, t, 1)).toBeNull();
    // 넘어간 뒤 같은 번호(0)로 다시 눌러도 무시
    expect(advanceReveal(next!, t + 600, 0)).toBeNull();
    // 기대 번호를 생략하면 검사하지 않는다
    expect(advanceReveal(g, t)?.questionIndex).toBe(1);
  });

  it("문제 출제 중·카운트다운·종료 상태에서는 넘기지 않는다", () => {
    const g = gameOf(["a"]);
    expect(canSkipReveal(g, g.questionStartedAt + 5_000)).toBe(false);
    expect(advanceReveal(g, g.questionStartedAt + 5_000, 0)).toBeNull();
    expect(advanceReveal({ ...g, phase: "finished" }, 99_000)).toBeNull();
  });

  it("마지막 문제에서 넘기면 끝난다", () => {
    let g = gameOf(["a"]);
    for (let i = 0; i < 2; i += 1) {
      const res = submitAnswer(g, { playerId: "a", questionIndex: i, text: QUESTIONS[i].word }, g.questionStartedAt + 1_000);
      if (res.kind !== "correct") throw new Error("정답이어야 함");
      g = advanceReveal(res.game, res.game.revealStartedAt! + 600, i)!;
    }
    const last = submitAnswer(g, { playerId: "a", questionIndex: 2, text: "전화위복" }, g.questionStartedAt + 1_000);
    if (last.kind !== "correct") throw new Error("정답이어야 함");
    expect(revealSkipButtonLabel(last.game)).toBe("결과 보기");
    const done = advanceReveal(last.game, last.game.revealStartedAt! + 700, 2);
    expect(done?.phase).toBe("finished");
    expect(done?.endedAt).toBe(last.game.revealStartedAt! + 700);
  });
});

describe("혼자 판 시간 초과: 정답 한 번 따라 치기", () => {
  const timedOutSolo = () => {
    const g = gameOf(["a"]);
    return advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
  };

  it("자동 진행하지 않는다(revealDurationMs 0, 타이머 없음)", () => {
    const g = timedOutSolo();
    expect(g.phase).toBe("reveal");
    expect(g.revealDurationMs).toBe(0);
    expect(isRevealCopyToContinue(g)).toBe(true);
    expect(isRevealAutoAdvance(g)).toBe(false);
    expect(nextTransitionDelayMs(g, g.revealStartedAt! + 10_000)).toBeNull();
    expect(advanceQuizGame(g, g.revealStartedAt! + 60_000)).toBe(g);
  });

  it("정답을 그대로 치면 바로 다음 문제로, 점수·기록은 그대로", () => {
    const g = timedOutSolo();
    const res = submitCopyAnswer(g, { playerId: "a", questionIndex: 0, text: " 고진감래 " }, g.revealStartedAt! + 3_000);
    expect(res.kind).toBe("advanced");
    if (res.kind !== "advanced") return;
    expect(res.game.phase).toBe("question");
    expect(res.game.questionIndex).toBe(1);
    expect(res.game.players[0].score).toBe(0);
    expect(res.game.players[0].wrongCount).toBe(0);
    expect(res.game.records).toEqual(g.records);
    expect(res.game.records[0].solvedBy).toBeNull();
  });

  it("틀리게 치면 그대로 머물고 오답 수도 늘지 않는다", () => {
    const g = timedOutSolo();
    const res = submitCopyAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감레" }, g.revealStartedAt! + 3_000);
    expect(res.kind).toBe("wrong");
    expect(g.players[0].wrongCount).toBe(0);
  });

  it("0.5초 잠금·문제 번호 불일치·남의 입력·빈 입력은 무시", () => {
    const g = timedOutSolo();
    const t = g.revealStartedAt!;
    expect(submitCopyAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감래" }, t + REVEAL_SKIP_LOCK_MS - 1).kind).toBe("ignored");
    expect(submitCopyAnswer(g, { playerId: "a", questionIndex: 1, text: "고진감래" }, t + 1_000).kind).toBe("ignored");
    expect(submitCopyAnswer(g, { playerId: "zz", questionIndex: 0, text: "고진감래" }, t + 1_000).kind).toBe("ignored");
    expect(submitCopyAnswer(g, { playerId: "a", questionIndex: 0, text: "   " }, t + 1_000).kind).toBe("ignored");
  });

  it("정답을 맞힌 reveal 이나 출제 중에는 따라 치기를 받지 않는다", () => {
    const g = gameOf(["a"]);
    expect(submitCopyAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 1_000).kind).toBe("ignored");
    const solved = submitAnswer(g, { playerId: "a", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 1_000);
    if (solved.kind !== "correct") throw new Error("정답이어야 함");
    expect(isRevealCopyToContinue(solved.game)).toBe(false);
    expect(
      submitCopyAnswer(solved.game, { playerId: "a", questionIndex: 0, text: "고진감래" }, solved.game.revealStartedAt! + 1_000).kind,
    ).toBe("ignored");
  });

  it("'그냥 넘어가기'(advanceReveal)로도 0.5초 뒤 넘어갈 수 있다", () => {
    const g = timedOutSolo();
    expect(advanceReveal(g, g.revealStartedAt! + 100, 0)).toBeNull();
    expect(advanceReveal(g, g.revealStartedAt! + 800, 0)?.questionIndex).toBe(1);
  });

  it("넘기기 버튼 문구: 따라 치기 중 '그냥 넘어가기', 정답 뒤 '다음', 마지막 문제 '결과 보기'", () => {
    const g = timedOutSolo();
    expect(revealSkipButtonLabel(g)).toBe("그냥 넘어가기");
    const solved = submitAnswer(gameOf(["a"]), { playerId: "a", questionIndex: 0, text: "고진감래" }, COUNTDOWN_MS + 1_000);
    if (solved.kind !== "correct") throw new Error("정답이어야 함");
    expect(revealSkipButtonLabel(solved.game)).toBe("다음");
    expect(revealSkipButtonLabel({ ...g, questionIndex: 2 })).toBe("결과 보기");
  });

  it("마지막 문제 따라 치기를 마치면 바로 결과(finished)", () => {
    let g = timedOutSolo();
    g = submitCopyAnswerOrThrow(g, 0, "고진감래", g.revealStartedAt! + 600);
    g = advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
    g = submitCopyAnswerOrThrow(g, 1, "일석이조", g.revealStartedAt! + 600);
    g = advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
    expect(isRevealCopyToContinue(g)).toBe(true);
    const end = submitCopyAnswer(g, { playerId: "a", questionIndex: 2, text: "전화위복" }, g.revealStartedAt! + 600);
    expect(end.kind).toBe("advanced");
    if (end.kind === "advanced") expect(end.game.phase).toBe("finished");
  });
});

function submitCopyAnswerOrThrow(g: QuizGame, questionIndex: number, text: string, now: number): QuizGame {
  const res = submitCopyAnswer(g, { playerId: "a", questionIndex, text }, now);
  if (res.kind !== "advanced") throw new Error("넘어가야 함");
  return res.game;
}
