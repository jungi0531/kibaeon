import { describe, expect, it } from "vitest";
import {
  COUNTDOWN_MS,
  QUESTION_MS,
  REVEAL_MULTI_MS,
  advanceQuizGame,
  canRematchMissed,
  createQuizGame,
  dropQuizLeavers,
  missedQuestionsOf,
  nextTransitionDelayMs,
  pickQuizQuestions,
  submitAnswer,
  truncateWrongText,
  type QuizQuestionInput,
  type QuizRosterEntry,
} from "./engine";

const roster: QuizRosterEntry[] = [
  { id: "p1", nickname: "준기", character: "mieum" },
  { id: "p2", nickname: "민수", character: "ieung" },
];

const sampleQuestions: QuizQuestionInput[] = [
  { index: 0, word: "고진감래", meaning: "고생 끝에 즐거움이 찾아옴" },
  { index: 1, word: "일석이조", meaning: "한 가지 일을 하여 두 가지 이익을 함께 얻음" },
  { index: 2, word: "전화위복", meaning: "불행한 일이 바뀌어 오히려 복이 됨" },
];

const startInQuestion = (now = 1_000) => {
  const g = createQuizGame({
    game: 1,
    hostId: "p1",
    roster,
    questions: sampleQuestions,
    now,
  });
  return advanceQuizGame(g, now + COUNTDOWN_MS);
};

describe("문제 출제(pickQuizQuestions)", () => {
  it("중복 없이 요청한 개수만큼 뽑고 직전 판 출제 단어는 우선 제외한다", () => {
    const first = pickQuizQuestions(10, [], () => 0.25);
    expect(first).toHaveLength(10);
    expect(new Set(first.map((q) => q.word)).size).toBe(10);

    const exclude = first.map((q) => q.word);
    const second = pickQuizQuestions(10, exclude, () => 0.25);
    expect(second).toHaveLength(10);
    const overlap = second.filter((q) => exclude.includes(q.word));
    expect(overlap).toHaveLength(0);
  });
});

describe("정답 판정·점수·questionIndex 가드", () => {
  it("힌트 전(5초 미만) 정답은 +3점, reveal(3.0초)로 전환", () => {
    const g = startInQuestion(1_000);
    const res = submitAnswer(g, { playerId: "p2", questionIndex: 0, text: "고진감래" }, 1_000 + COUNTDOWN_MS + 2_300);
    expect(res.kind).toBe("correct");
    if (res.kind !== "correct") return;
    expect(res.points).toBe(3);
    expect(res.elapsedMs).toBe(2_300);
    expect(res.game.phase).toBe("reveal");
    expect(res.game.revealDurationMs).toBe(REVEAL_MULTI_MS);
    expect(res.game.players.find((p) => p.id === "p2")?.score).toBe(3);
    expect(res.game.players.find((p) => p.id === "p2")?.noHintCount).toBe(1);
    expect(res.game.records).toHaveLength(1);
    expect(res.game.records[0].solvedBy).toBe("p2");
  });

  it("초성 힌트 중(5초 이상 15초 미만) 정답은 +2점", () => {
    const g = startInQuestion(1_000);
    const res = submitAnswer(g, { playerId: "p1", questionIndex: 0, text: "고진감래" }, 1_000 + COUNTDOWN_MS + 6_500);
    expect(res.kind).toBe("correct");
    if (res.kind !== "correct") return;
    expect(res.points).toBe(2);
    expect(res.game.players.find((p) => p.id === "p1")?.score).toBe(2);
    expect(res.game.players.find((p) => p.id === "p1")?.noHintCount).toBe(0);
  });

  it("글자 힌트 중(15초 이상) 정답은 +1점, 기록에도 1점", () => {
    const g = startInQuestion(1_000);
    const res = submitAnswer(g, { playerId: "p1", questionIndex: 0, text: "고진감래" }, g.questionStartedAt + 15_000);
    expect(res.kind).toBe("correct");
    if (res.kind !== "correct") return;
    expect(res.points).toBe(1);
    expect(res.game.records[0].points).toBe(1);
    expect(res.game.records[0].hanja).toBe("苦盡甘來");
  });

  it("오답은 wrongCount를 올리고 말풍선용 텍스트를 돌려준다", () => {
    const g = startInQuestion(1_000);
    const res = submitAnswer(g, { playerId: "p2", questionIndex: 0, text: "  새옹지마  " }, 1_000 + COUNTDOWN_MS + 1_000);
    expect(res.kind).toBe("wrong");
    if (res.kind !== "wrong") return;
    expect(res.displayText).toBe("새옹지마");
    expect(res.game.players.find((p) => p.id === "p2")?.wrongCount).toBe(1);
  });

  it("지연 도착한 이전 문제(questionIndex 불일치) 정답·오답은 무시한다", () => {
    const g = startInQuestion(1_000);
    const solved = submitAnswer(g, { playerId: "p1", questionIndex: 0, text: "고진감래" }, 1_000 + COUNTDOWN_MS + 1_000);
    expect(solved.kind).toBe("correct");
    if (solved.kind !== "correct") return;

    // reveal 중 제출은 무시
    const duringReveal = submitAnswer(solved.game, { playerId: "p2", questionIndex: 0, text: "고진감래" }, 1_000 + COUNTDOWN_MS + 1_500);
    expect(duringReveal.kind).toBe("ignored");

    // 다음 문제(index 1)로 전환된 뒤 index 0 제출은 무시
    const q1 = advanceQuizGame(solved.game, 1_000 + COUNTDOWN_MS + 1_000 + REVEAL_MULTI_MS);
    expect(q1.questionIndex).toBe(1);
    const stale = submitAnswer(q1, { playerId: "p2", questionIndex: 0, text: "일석이조" }, q1.questionStartedAt + 500);
    expect(stale.kind).toBe("ignored");
  });

  it("여럿 판 시간 초과도 3초 reveal 후 다음 문제로 넘어간다", () => {
    const g = startInQuestion(1_000);
    const timedOut = advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
    expect(timedOut.phase).toBe("reveal");
    expect(timedOut.revealDurationMs).toBe(REVEAL_MULTI_MS);
    expect(timedOut.records[0].solvedBy).toBeNull();
    expect(timedOut.records[0].points).toBe(0);

    const stillReveal = advanceQuizGame(timedOut, timedOut.revealStartedAt! + REVEAL_MULTI_MS - 1);
    expect(stillReveal.phase).toBe("reveal");

    const nextQ = advanceQuizGame(timedOut, timedOut.revealStartedAt! + REVEAL_MULTI_MS);
    expect(nextQ.phase).toBe("question");
    expect(nextQ.questionIndex).toBe(1);
  });

  it("마지막 문제 reveal이 끝나면 finished 상태가 되고 못 맞힌 문제 리매치 조건(3개 이상)을 판정한다", () => {
    let g = startInQuestion(1_000);
    for (let i = 0; i < 3; i++) {
      g = advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
      g = advanceQuizGame(g, g.revealStartedAt! + REVEAL_MULTI_MS);
    }
    expect(g.phase).toBe("finished");
    expect(g.endedAt).not.toBeNull();
    expect(missedQuestionsOf(g)).toHaveLength(3);
    expect(canRematchMissed(g)).toBe(true);
    expect(nextTransitionDelayMs(g, g.endedAt!)).toBeNull();
  });

  it("오답 말풍선은 9자를 넘기면 말줄임한다", () => {
    expect(truncateWrongText("고진감래")).toBe("고진감래");
    expect(truncateWrongText("가나다라마바사아자")).toBe("가나다라마바사아자");
    expect(truncateWrongText("가나다라마바사아자차카")).toBe("가나다라마바사아자…");
  });

  it("참가자 이탈로 남은 인원이 1명 이하가 되면 경기를 종료한다", () => {
    const g = startInQuestion(1_000);
    const dropped = dropQuizLeavers(g, new Set(["p2"]), 5_000);
    expect(dropped.players.find((p) => p.id === "p2")?.left).toBe(true);
    expect(dropped.phase).toBe("finished");
  });
});

describe("제한 시간(21초) 초과 정답 방어", () => {
  it("문제 시작 + 21초 이후 도착한 정답은 거부한다", () => {
    const g = startInQuestion();
    const word = g.questions[0].word;
    expect(submitAnswer(g, { playerId: "p2", questionIndex: 0, text: word }, g.questionStartedAt + QUESTION_MS).kind).toBe("ignored");
    expect(submitAnswer(g, { playerId: "p2", questionIndex: 0, text: word }, g.questionStartedAt + QUESTION_MS + 500).kind).toBe("ignored");
    expect(submitAnswer(g, { playerId: "p2", questionIndex: 0, text: word }, g.questionStartedAt + QUESTION_MS - 1).kind).toBe("correct");
  });
});

import { idiomsForPack } from "@/lib/words/idioms";
import { idiomDetails, normalizeAnswer } from "./engine";

describe("분류 팩 출제", () => {
  const seq = () => {
    let i = 0;
    return () => ((i += 0.137) % 1);
  };

  it("KBS 빈출 팩은 kbs 성어만, 입문·기본 팩은 basic 성어만 낸다", () => {
    for (const pack of ["kbs", "basic"] as const) {
      const pool = new Set(idiomsForPack(pack).map((e) => e.word));
      const picked = pickQuizQuestions(30, [], seq(), pack);
      expect(picked).toHaveLength(30);
      expect(picked.every((q) => pool.has(q.word))).toBe(true);
    }
  });

  it("팩을 주지 않으면 전체에서 낸다", () => {
    expect(pickQuizQuestions(10, [], seq())).toHaveLength(10);
  });

  it("직전 판 단어 제외는 팩 안에서도 지킨다", () => {
    const first = pickQuizQuestions(10, [], seq(), "kbs");
    const second = pickQuizQuestions(10, first.map((q) => q.word), seq(), "kbs");
    expect(second.filter((q) => first.some((f) => f.word === q.word))).toHaveLength(0);
  });

  it("출제 문제는 한자·음훈을 함께 싣는다", () => {
    const [q] = pickQuizQuestions(1, [], () => 0, "all");
    expect(q.hanja).toHaveLength(4);
    expect(q.eumhun).toHaveLength(4);
  });

  it("createQuizGame 은 팩을 기록하고(기본 전체) 빠진 한자·음훈을 단어로 채운다", () => {
    const g = createQuizGame({ game: 1, hostId: "p1", roster, questions: sampleQuestions, now: 0 });
    expect(g.pack).toBe("all");
    expect(g.questions[1].hanja).toBe("一石二鳥");
    expect(g.questions[1].eumhun?.[3]).toEqual({ hun: "새", eum: "조" });
    const kbs = createQuizGame({ game: 1, hostId: "p1", roster, questions: sampleQuestions, now: 0, pack: "kbs" });
    expect(kbs.pack).toBe("kbs");
  });

  it("idiomDetails: 모르는 단어는 빈 한자·음훈 없음", () => {
    expect(idiomDetails("가나다라")).toEqual({ hanja: "", eumhun: null });
    expect(idiomDetails("고진감래").hanja).toBe("苦盡甘來");
  });

  it("시간 초과 기록과 못 맞힌 문제 목록도 한자·음훈을 유지한다", () => {
    let g = startInQuestion(1_000);
    g = advanceQuizGame(g, g.questionStartedAt + QUESTION_MS);
    expect(g.records[0].hanja).toBe("苦盡甘來");
    expect(g.records[0].eumhun?.[0]).toEqual({ hun: "쓸", eum: "고" });
    expect(missedQuestionsOf(g)[0].hanja).toBe("苦盡甘來");
  });

  it("normalizeAnswer 는 앞뒤 공백을 지운다", () => {
    expect(normalizeAnswer("  고진감래 ")).toBe("고진감래");
  });
});
