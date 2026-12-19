import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuizCountPicker } from "./quiz-count-picker";
import { RevealTiles } from "./reveal-tiles";

describe("단어 퀴즈전 UI 컴포넌트", () => {
  it("QuizCountPicker는 10·20·30문제 라디오 버튼을 렌더링한다", () => {
    const html = renderToStaticMarkup(<QuizCountPicker value={20} onChange={() => {}} />);
    expect(html).toContain("10문제");
    expect(html).toContain("20문제");
    expect(html).toContain("30문제");
    expect(html).toContain('data-testid="quiz-count-20"');
    expect(html).toContain('aria-checked="true"');
  });

  it("RevealTiles는 출제 중 초성만, 공개 중 정답 4글자를 렌더링한다", () => {
    const qHtml = renderToStaticMarkup(
      <RevealTiles word="고진감래" questionKey="1-0" phase="question" elapsedMs={8_000} solved={false} />,
    );
    expect(qHtml).toContain("ㄱ");
    expect(qHtml).toContain("ㅈ");
    expect(qHtml).not.toContain("고");

    const rHtml = renderToStaticMarkup(
      <RevealTiles word="고진감래" questionKey="1-0" phase="reveal" elapsedMs={15_000} solved={true} />,
    );
    expect(rHtml).toContain("고");
    expect(rHtml).toContain("진");
    expect(rHtml).toContain("감");
    expect(rHtml).toContain("래");
  });
});

import { createQuizGame, type QuizGame } from "@/lib/quiz/engine";
import { createQuizRoomState } from "@/lib/quiz/room";
import { QuizResult } from "./result";
import type { QuizRoom } from "./use-quiz-room";

describe("결과 화면", () => {
  const base = createQuizGame({
    game: 1,
    hostId: "a",
    roster: [
      { id: "a", nickname: "준기", character: "mieum" },
      { id: "b", nickname: "민수", character: "ieung" },
    ],
    questions: [{ index: 0, word: "고진감래", meaning: "고생 끝에 즐거움이 찾아옴" }],
    now: 0,
  });
  const game: QuizGame = {
    ...base,
    phase: "finished",
    endedAt: 10_000,
    players: base.players.map((p) => ({ ...p, score: 2, noHintCount: 1, correctCount: 1, totalCorrectElapsedMs: 2_000, wrongCount: 3 })),
    records: [{ index: 0, word: "고진감래", meaning: "m", solvedBy: "a", points: 2, elapsedMs: 2_000, solvedAt: 5_000 }],
  };
  const room: QuizRoom = {
    state: { ...createQuizRoomState("a"), game },
    status: "joined",
    phase: "finished",
    connection: "connected",
    isHost: true,
    canStart: true,
    questionCount: 10,
    setQuestionCount: () => {},
    startGame: () => {},
    submitGuess: () => {},
    rematch: () => {},
  };

  it("공동 1위는 함께 우승으로 적고, 칭호는 이모지 대신 선 아이콘(svg)을 쓴다", () => {
    const html = renderToStaticMarkup(<QuizResult code="K7P2QX" room={room} game={game} />);
    expect(html).toContain("준기, 민수 우승!");
    expect(html).not.toMatch(/[⚡🧠💬]/u);
    expect(html).toMatch(/data-testid="quiz-title-fastest"[^>]*><svg/);
  });
});

import type { PresenceMeta } from "@/lib/duel/protocol";
import { advanceQuizGame } from "@/lib/quiz/engine";
import { quizRoomReducer } from "@/lib/quiz/room";
import { QuizWaiting } from "./waiting-room";
import { QuizPlay } from "./play";

const seat = (id: string, joinedAt: number): PresenceMeta => ({
  playerId: id,
  nickname: id === "a" ? "준기" : "민수",
  ready: false,
  round: 0,
  character: "mieum",
  joinedAt,
});

const roomFor = (meId: string, ids: readonly string[], game: QuizGame | null = null): QuizRoom => {
  const s = quizRoomReducer(createQuizRoomState(meId), {
    type: "presence",
    members: ids.map((id, i) => seat(id, i + 1)),
    now: 100,
  });
  const isHost = ids[0] === meId;
  return {
    state: { ...s, game },
    status: "joined",
    phase: game ? (game.phase === "finished" ? "finished" : "playing") : "waiting",
    connection: "connected",
    isHost,
    canStart: isHost && (!game || game.phase === "finished"),
    questionCount: 10,
    setQuestionCount: () => {},
    startGame: () => {},
    submitGuess: () => {},
    rematch: () => {},
  };
};

const startButton = (html: string): string => html.match(/<button[^>]*data-testid="quiz-start"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? "";

describe("대기실 혼자 시작", () => {
  it("방장 혼자면 '혼자 시작하기' 버튼이 켜져 있고 혼자 안내가 보인다", () => {
    const html = renderToStaticMarkup(<QuizWaiting code="K7P2QX" room={roomFor("a", ["a"])} />);
    const btn = startButton(html);
    expect(btn).toContain("혼자 시작하기");
    expect(btn).not.toContain("disabled");
    expect(html).toContain("혼자서도 바로 시작할 수 있어요.");
  });

  it("2명이면 기존 '퀴즈 시작하기'", () => {
    const html = renderToStaticMarkup(<QuizWaiting code="K7P2QX" room={roomFor("a", ["a", "b"])} />);
    expect(startButton(html)).toContain("퀴즈 시작하기");
    expect(html).toContain("모두 모였어요!");
    expect(html).not.toMatch(/1:1|1대1|일대일/);
  });
});

const QS = [
  { index: 0, word: "고진감래", meaning: "고생 끝에 즐거움이 찾아옴" },
  { index: 1, word: "일석이조", meaning: "한 가지 일로 두 가지 이득" },
  { index: 2, word: "전화위복", meaning: "재앙이 바뀌어 복이 됨" },
  { index: 3, word: "새옹지마", meaning: "인생의 길흉화복은 알 수 없음" },
];

const soloFinished = (): QuizGame => {
  const g = createQuizGame({
    game: 2,
    hostId: "a",
    roster: [{ id: "a", nickname: "준기", character: "mieum" }],
    questions: QS,
    now: 0,
  });
  return {
    ...g,
    phase: "finished",
    endedAt: 90_000,
    players: g.players.map((p) => ({ ...p, score: 3, noHintCount: 1, correctCount: 2, totalCorrectElapsedMs: 8_000 })),
    records: [
      { index: 0, word: "고진감래", meaning: "m", solvedBy: "a", points: 2, elapsedMs: 3_000, solvedAt: 1 },
      { index: 1, word: "일석이조", meaning: "m", solvedBy: "a", points: 1, elapsedMs: 5_000, solvedAt: 2 },
      { index: 2, word: "전화위복", meaning: "m", solvedBy: null, points: 0, elapsedMs: null, solvedAt: null },
      { index: 3, word: "새옹지마", meaning: "m", solvedBy: null, points: 0, elapsedMs: null, solvedAt: null },
    ],
  };
};

describe("결과 화면 혼자/여럿 분기", () => {
  it("혼자 판: 맞힌 개수 제목·요약, 우승·순위·칭호 없이 1인 버튼", () => {
    const g = soloFinished();
    const html = renderToStaticMarkup(<QuizResult code="K7P2QX" room={roomFor("a", ["a"], g)} game={g} />);
    expect(html).toContain('data-testid="quiz-solo-result"');
    expect(html).toContain("4문제 중 2문제 정답!");
    expect(html).toContain("3점");
    expect(html).toContain("4.0초");
    expect(html).not.toContain("우승");
    expect(html).not.toContain('data-testid="quiz-rank"');
    expect(html).not.toContain('data-testid="quiz-titles"');
    expect(html).toContain("다시 도전하기");
    expect(html).toContain("친구 초대해서 대결하기");
    expect(html).toContain("로비로");
    // 못 맞힌 문제 2개 < 3개 → 기존 조건대로 버튼 없음
    expect(html).not.toContain("못 맞힌 문제만 다시 풀기");
  });

  it("혼자 판에서 못 맞힌 문제가 3개 이상이면 다시 풀기 버튼(개수)", () => {
    const base = soloFinished();
    const g: QuizGame = {
      ...base,
      records: base.records.map((r) => ({ ...r, solvedBy: r.index === 0 ? "a" : null })),
    };
    const html = renderToStaticMarkup(<QuizResult code="K7P2QX" room={roomFor("a", ["a"], g)} game={g} />);
    expect(html).toContain("못 맞힌 문제만 다시 풀기 (3)");
  });

  it("혼자 판 결과 중 친구가 들어오면 다음 판은 함께 하기로 바뀐다", () => {
    const g = soloFinished();
    const html = renderToStaticMarkup(<QuizResult code="K7P2QX" room={roomFor("a", ["a", "b"], g)} game={g} />);
    expect(html).toContain('data-testid="quiz-solo-result"');
    expect(html).toContain("친구와 함께 다시 하기");
  });

  it("여럿 판은 기존 순위표·우승 문구를 유지한다", () => {
    const solo = soloFinished();
    const base = createQuizGame({
      game: 2,
      hostId: "a",
      roster: [
        { id: "a", nickname: "준기", character: "mieum" },
        { id: "b", nickname: "민수", character: "ieung" },
      ],
      questions: QS,
      now: 0,
    });
    const multi: QuizGame = {
      ...base,
      phase: "finished",
      endedAt: 90_000,
      records: solo.records,
      players: base.players.map((p) => (p.id === "a" ? { ...p, score: 3, correctCount: 2, totalCorrectElapsedMs: 8_000 } : p)),
    };
    const html = renderToStaticMarkup(<QuizResult code="K7P2QX" room={roomFor("a", ["a", "b"], multi)} game={multi} />);
    expect(html).toContain("준기 우승!");
    expect(html).not.toContain('data-testid="quiz-solo-result"');
    expect(html).toContain('data-testid="quiz-rank"');
    expect(html).toContain("새 문제로 다시 하기");
  });
});

describe("경기 화면 혼자 판·관전", () => {
  const soloPlaying = advanceQuizGame(
    createQuizGame({ game: 3, hostId: "a", roster: [{ id: "a", nickname: "준기", character: "mieum" }], questions: QS, now: 0 }),
    3_000,
  );

  it("혼자 판 시간 초과 문구", () => {
    const timedOut = advanceQuizGame(soloPlaying, 3_000 + 15_000);
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], timedOut)} now={18_100} />);
    expect(html).toContain("시간 초과예요 · 다음 문제로 넘어가요");
    expect(html).not.toContain("아무도 못 맞혔어요");
  });

  it("로스터 밖 늦은 입장자에겐 입력창 대신 관전 안내", () => {
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("b", ["a", "b"], soloPlaying)} now={4_000} />);
    expect(html).toContain("이번 판은 구경 중이에요");
    expect(html).not.toContain('data-testid="quiz-input"');
  });

  it("참가자는 입력창이 그대로 보인다", () => {
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a", "b"], soloPlaying)} now={4_000} />);
    expect(html).toContain('data-testid="quiz-input"');
    expect(html).not.toContain("이번 판은 구경 중이에요");
  });
});
