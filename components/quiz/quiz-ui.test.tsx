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
    const html = renderToStaticMarkup(<QuizResult room={room} game={game} />);
    expect(html).toContain("준기, 민수 우승!");
    expect(html).not.toMatch(/[⚡🧠💬]/u);
    expect(html).toMatch(/data-testid="quiz-title-fastest"[^>]*><svg/);
  });
});
