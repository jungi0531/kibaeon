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
    players: base.players.map((p) => ({ ...p, score: 3, noHintCount: 1, correctCount: 1, totalCorrectElapsedMs: 2_000, wrongCount: 3 })),
    records: [{ ...base.questions[0], solvedBy: "a", points: 3, elapsedMs: 2_000, solvedAt: 5_000 }],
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
    pack: "all",
    setPack: () => {},
    startGame: () => {},
    submitGuess: () => {},
    skipReveal: () => {},
    submitCopy: () => "ignored",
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
    pack: "all",
    setPack: () => {},
    startGame: () => {},
    submitGuess: () => {},
    skipReveal: () => {},
    submitCopy: () => "ignored",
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
      { index: 0, word: "고진감래", meaning: "m", hanja: "", eumhun: null, solvedBy: "a", points: 2, elapsedMs: 3_000, solvedAt: 1 },
      { index: 1, word: "일석이조", meaning: "m", hanja: "", eumhun: null, solvedBy: "a", points: 1, elapsedMs: 5_000, solvedAt: 2 },
      { index: 2, word: "전화위복", meaning: "m", hanja: "", eumhun: null, solvedBy: null, points: 0, elapsedMs: null, solvedAt: null },
      { index: 3, word: "새옹지마", meaning: "m", hanja: "", eumhun: null, solvedBy: null, points: 0, elapsedMs: null, solvedAt: null },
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
    const timedOut = advanceQuizGame(soloPlaying, 3_000 + 21_000);
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], timedOut)} now={24_100} />);
    expect(html).toContain("시간 초과예요");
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

import { QuizPackPicker } from "./quiz-pack-picker";
import { QuizSubmitButton, RevealSkipButton } from "./play";
import { submitAnswer } from "@/lib/quiz/engine";

describe("사자성어 팩 고르기", () => {
  it("전체·KBS 빈출·입문·기본 3칸 라디오, 고른 칸만 aria-checked", () => {
    const html = renderToStaticMarkup(<QuizPackPicker value="kbs" onChange={() => {}} />);
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    for (const pack of ["all", "kbs", "basic"]) expect(html).toContain('data-testid="quiz-pack-' + pack + '"');
    expect(html).toMatch(/aria-checked="true"[^>]*data-testid="quiz-pack-kbs"/);
    expect(html).toMatch(/aria-checked="false"[^>]*data-testid="quiz-pack-all"/);
    expect(html).toContain("grid-cols-3");
    expect(html).toContain("KBS 빈출");
    expect(html).toContain("입문·기본");
  });

  it("compact 는 설명 줄을 빼서 방 만들기 시트 높이를 아낀다(설명은 title 로)", () => {
    const full = renderToStaticMarkup(<QuizPackPicker value="basic" onChange={() => {}} />);
    expect(full).toContain('data-testid="quiz-pack-detail"');
    expect(full).toContain("일상·교양 필수 성어");
    const compact = renderToStaticMarkup(<QuizPackPicker value="basic" onChange={() => {}} compact />);
    expect(compact).not.toContain('data-testid="quiz-pack-detail"');
    expect(compact).toContain('title="일상·교양 필수 성어"');
  });

  it("대기실: 배지에 팩·문제 수, 방장은 팩도 고른다", () => {
    const room = { ...roomFor("a", ["a"]), pack: "kbs" as const };
    const html = renderToStaticMarkup(<QuizWaiting code="K7P2QX" room={room} />);
    expect(html).toContain("KBS 빈출 · 10문제");
    expect(html).toContain('data-testid="quiz-pack-basic"');
    expect(html).toContain("21초");
  });

  it("대기실: 손님에겐 팩 고르기가 없고 배지만 보인다", () => {
    const html = renderToStaticMarkup(<QuizWaiting code="K7P2QX" room={roomFor("b", ["a", "b"])} />);
    expect(html).toContain("사자성어 전체 · 10문제");
    expect(html).not.toContain('data-testid="quiz-pack-basic"');
  });
});

describe("점수 단계 배지", () => {
  const solo = () =>
    advanceQuizGame(
      createQuizGame({ game: 4, hostId: "a", roster: [{ id: "a", nickname: "준기", character: "mieum" }], questions: QS, now: 0 }),
      3_000,
    );
  const tier = (html: string) => html.match(/data-testid="quiz-score-tier"[^>]*>([^<]*)</)?.[1];

  it("노힌트 +3점 → 초성 힌트 +2점 → 글자 힌트 +1점", () => {
    const g = solo();
    expect(tier(renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], g)} now={3_000 + 1_000} />))).toBe("노힌트 +3점");
    expect(tier(renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], g)} now={3_000 + 6_000} />))).toBe("초성 힌트 +2점");
    expect(tier(renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], g)} now={3_000 + 16_000} />))).toBe("글자 힌트 +1점");
  });

  it("힌트 상태 줄이 글자 단계를 알려 준다", () => {
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], solo())} now={3_000 + 16_600} />);
    expect(html).toContain("글자 2/3 공개");
  });
});

describe("힌트 타일 3단계 + 한자·음훈 줄", () => {
  const eumhun = [
    { hun: "쓸", eum: "고" },
    { hun: "다할", eum: "진" },
    { hun: "달", eum: "감" },
    { hun: "올", eum: "래" },
  ] as const;

  it("출제 중: 숨김·초성·글자 칸이 서로 다른 모양", () => {
    const html = renderToStaticMarkup(
      <RevealTiles word="고진감래" hanja="苦盡甘來" eumhun={eumhun} questionKey="1-0" phase="question" elapsedMs={16_500} solved={false} />,
    );
    expect(html.match(/data-kind="char"/g)).toHaveLength(2);
    expect(html.match(/data-kind="chosung"/g)).toHaveLength(2);
    expect(html).toContain("고");
    expect(html).toContain("진");
    expect(html).not.toContain("감");
    expect(html).not.toContain('data-testid="quiz-hanja-row"');
    const charTile = html.match(/<div[^>]*data-kind="char"[^>]*>/)?.[0] ?? "";
    const chosungTile = html.match(/<div[^>]*data-kind="chosung"[^>]*>/)?.[0] ?? "";
    expect(charTile).toContain("border-accent");
    expect(chosungTile).not.toContain("border-accent");
    const early = renderToStaticMarkup(
      <RevealTiles word="고진감래" hanja="苦盡甘來" eumhun={eumhun} questionKey="1-0" phase="question" elapsedMs={0} solved={false} />,
    );
    expect(early.match(/data-kind="hidden"/g)).toHaveLength(4);
    expect(early).toContain("border-dashed");
  });

  it("정답 공개: 키캡 4칸 아래 4열 한자·음훈", () => {
    const html = renderToStaticMarkup(
      <RevealTiles word="고진감래" hanja="苦盡甘來" eumhun={eumhun} questionKey="1-0" phase="reveal" elapsedMs={21_000} solved />,
    );
    const row = html.slice(html.indexOf('data-testid="quiz-hanja-row"'));
    expect(row).toContain("grid-cols-4");
    for (const ch of ["苦", "盡", "甘", "來", "쓸 고", "다할 진", "달 감", "올 래"]) expect(row).toContain(ch);
    expect(row).toContain("break-keep");
    expect(html.indexOf("래")).toBeLessThan(html.indexOf('data-testid="quiz-hanja-row"'));
  });

  it("한자 정보가 없으면 한자 줄을 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      <RevealTiles word="가나다라" hanja="" eumhun={null} questionKey="1-0" phase="reveal" elapsedMs={21_000} solved />,
    );
    expect(html).not.toContain('data-testid="quiz-hanja-row"');
  });
});

describe("결과 복습: 한자·음훈 늘 보이기", () => {
  it("제목에 (한자), 바로 아래 음훈 한 줄, 그 아래 뜻", () => {
    const g = soloFinished();
    const withHanja: QuizGame = { ...g, records: g.records.map((r) => ({ ...r, ...g.questions[r.index] })) };
    const html = renderToStaticMarkup(<QuizResult code="K7P2QX" room={roomFor("a", ["a"], withHanja)} game={withHanja} />);
    expect(html.replace(/<[^>]+>/g, "")).toContain("전화위복 (轉禍爲福)");
    expect(html).toContain("구를 전 · 재앙 화 · 할 위 · 복 복");
    expect(html).toContain('data-testid="quiz-review-eumhun"');
    const item = html.slice(html.indexOf("(轉禍爲福)"));
    expect(item.indexOf("구를 전 · 재앙 화")).toBeLessThan(item.indexOf("재앙이 바뀌어 복이 됨"));
  });
});

describe("혼자 판 정답 공개 넘기기·따라 치기", () => {
  const soloStart = () =>
    advanceQuizGame(
      createQuizGame({ game: 5, hostId: "a", roster: [{ id: "a", nickname: "준기", character: "mieum" }], questions: QS, now: 0 }),
      3_000,
    );
  const solvedAt = (g: QuizGame, i: number) => {
    const res = submitAnswer(g, { playerId: "a", questionIndex: i, text: QS[i].word }, g.questionStartedAt + 1_000);
    if (res.kind !== "correct") throw new Error("정답이어야 함");
    return res.game;
  };
  const skipBtn = (html: string) => html.match(/<button[^>]*data-testid="quiz-reveal-skip"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? "";
  const input = (html: string) => html.match(/<input[^>]*data-testid="quiz-input"[^>]*>/)?.[0] ?? "";

  it("정답 뒤: '다음' 버튼 + Enter 안내, 0.5초 전엔 잠김 표시", () => {
    const g = solvedAt(soloStart(), 0);
    const t = g.revealStartedAt!;
    const locked = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], g)} now={t + 100} />);
    expect(skipBtn(locked)).toContain("다음");
    expect(skipBtn(locked)).toContain('aria-disabled="true"');
    expect(locked).toContain("Enter로 바로 넘기기");
    const open = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], g)} now={t + 600} />);
    expect(skipBtn(open)).toContain('aria-disabled="false"');
    expect(input(open)).not.toContain("disabled");
    expect(open).not.toContain('data-testid="quiz-copy-prompt"');
  });

  it("마지막 문제는 '결과 보기'", () => {
    const g = solvedAt({ ...soloStart(), questionIndex: 3 }, 3);
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], g)} now={g.revealStartedAt! + 600} />);
    expect(skipBtn(html)).toContain("결과 보기");
  });

  it("시간 초과: 따라 치기 안내 + '그냥 넘어가기', 입력창은 켜진 채", () => {
    const s = soloStart();
    const g = advanceQuizGame(s, s.questionStartedAt + 21_000);
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a"], g)} now={g.revealStartedAt! + 600} />);
    expect(html).toContain('data-testid="quiz-copy-prompt"');
    expect(html).toContain("정답을 한 번 따라 쳐 보세요");
    expect(skipBtn(html)).toContain("그냥 넘어가기");
    expect(input(html)).not.toContain("disabled");
  });

  it("여럿 판 정답 공개에는 넘기기 버튼이 없다", () => {
    const multi = advanceQuizGame(
      createQuizGame({
        game: 6,
        hostId: "a",
        roster: [
          { id: "a", nickname: "준기", character: "mieum" },
          { id: "b", nickname: "민수", character: "ieung" },
        ],
        questions: QS,
        now: 0,
      }),
      3_000,
    );
    const g = advanceQuizGame(multi, multi.questionStartedAt + 21_000);
    const html = renderToStaticMarkup(<QuizPlay room={roomFor("a", ["a", "b"], g)} now={g.revealStartedAt! + 600} />);
    expect(html).not.toContain('data-testid="quiz-reveal-skip"');
    expect(html).not.toContain('data-testid="quiz-copy-prompt"');
  });

  it("넘기기 버튼은 누를 때 포커스를 뺏지 않는다(pointerdown·mousedown preventDefault)", () => {
    let skipped = 0;
    const el = RevealSkipButton({ label: "다음", locked: false, onSkip: () => (skipped += 1) });
    let prevented = 0;
    const ev = { preventDefault: () => (prevented += 1) };
    el.props.onPointerDown(ev);
    el.props.onMouseDown(ev);
    expect(prevented).toBe(2);
    el.props.onClick(ev);
    expect(skipped).toBe(1);
    expect(el.props["data-testid"]).toBe("quiz-reveal-skip");
    expect(el.props.type).toBe("button");
  });

  it("제출 버튼도 누를 때 포커스를 뺏지 않는다(모바일 가상 키보드 유지)", () => {
    const el = QuizSubmitButton();
    let prevented = 0;
    const ev = { preventDefault: () => (prevented += 1) };
    el.props.onPointerDown(ev);
    el.props.onMouseDown(ev);
    expect(prevented).toBe(2);
    expect(el.props["data-testid"]).toBe("quiz-submit");
    expect(el.props.type).toBe("submit");
  });
});
