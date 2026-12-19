/**
 * 퀴즈 화면 표시 헬퍼(순수 함수).
 */
import type { HanjaReading, IdiomReadings } from "@/lib/words/idioms";
import { CHOSUNG_HINT_STEPS_MS, revealedCharCount, revealedChosungCount } from "./chosung";
import type { QuizGame, QuizQuestionRecord } from "./engine";
import {
  DEFAULT_QUIZ_PACK,
  QUIZ_PACK_META,
  isQuizPack,
  isQuizQuestionCount,
  serializeQuizCountParam,
  serializeQuizPackParam,
  type QuizPack,
  type QuizQuestionCount,
} from "./config";

/** /quiz 홈 제목·메타 설명: 혼자서도, 친구와도 */
export const QUIZ_HOME_TITLE = "단어 퀴즈전 (혼자 또는 2~4명)";
export const QUIZ_META_DESCRIPTION =
  "뜻을 보고 4글자 사자성어를 맞히는 실시간 타자 퀴즈. 초성·글자 2단계 힌트, 빨리 맞힐수록 3점·2점·1점. 혼자서도, 친구 2~4명과도 즐겨요.";
/** /quiz 홈 안내 */
export const QUIZ_HOME_INTRO =
  "뜻을 보고 4글자 사자성어를 먼저 치는 실시간 퀴즈예요. 혼자서도 바로 할 수 있어요. 힌트 없이 맞히면 3점, 초성 힌트 뒤 2점, 글자 힌트 뒤 1점!";
/** 대기실 게임 규칙 */
export const QUIZ_RULES: readonly string[] = [
  "뜻을 보고 4글자 사자성어를 입력해 Enter!",
  "5초부터 2.5초마다 초성이, 15초부터 1.5초마다 글자가 열려요(마지막 글자는 안 열려요).",
  "노힌트 +3점, 초성 힌트 +2점, 글자 힌트 +1점! 제한 시간은 21초예요.",
  "친구가 친 오답은 캐릭터 위 말풍선으로 보여요.",
];

export const formatElapsedSec = (ms: number): string => (Math.max(0, ms) / 1000).toFixed(1) + "초";

const packQuery = (pack: QuizPack | undefined): string =>
  pack !== undefined && isQuizPack(pack) && pack !== DEFAULT_QUIZ_PACK ? "pack=" + serializeQuizPackParam(pack) : "";

/** 초대 링크. 문제 수(유효한 프리셋)를 주면 ?count=, 전체가 아닌 팩이면 pack= 을 싣는다 */
export const quizInviteUrl = (code: string, origin: string, count?: QuizQuestionCount, pack?: QuizPack): string => {
  const path = (origin ? origin.replace(/\/$/, "") : "") + "/quiz/" + code;
  const params = [
    count !== undefined && isQuizQuestionCount(count) ? "count=" + serializeQuizCountParam(count) : "",
    packQuery(pack),
  ].filter(Boolean);
  return params.length > 0 ? path + "?" + params.join("&") : path;
};

/** 방 만들기 후 이동할 주소(전체 팩이면 pack 생략) */
export const quizRoomPath = (code: string, count: QuizQuestionCount, pack: QuizPack): string =>
  quizInviteUrl(code, "", count, pack);

/** 대기실 배지: "KBS 빈출 · 10문제" / "사자성어 전체 · 10문제" */
export const quizPackBadge = (pack: QuizPack, count: number): string =>
  (pack === "all" ? "사자성어 " : "") + QUIZ_PACK_META[pack].label + " · " + count + "문제";

/** 문제 아래 힌트 상태 줄: 첫 초성까지 남은 초 → 초성 n/4 → 글자 n/3 */
export const quizHintStatus = (elapsedMs: number): string => {
  const chars = revealedCharCount(elapsedMs);
  if (chars > 0) return "글자 " + chars + "/3 공개";
  const chosung = revealedChosungCount(elapsedMs);
  if (chosung > 0) return "초성 " + chosung + "/4 공개";
  return Math.max(1, Math.ceil((CHOSUNG_HINT_STEPS_MS[0] - elapsedMs) / 1000)) + "초 뒤 첫 초성 공개";
};

/** 음훈 한 칸: "한 일" */
export const formatEumhunSlot = (r: HanjaReading): string => r.hun + " " + r.eum;

/** 음훈 한 줄: "한 일 · 돌 석 · 두 이 · 새 조" (없으면 빈 문자열) */
export const formatEumhunLine = (eumhun: IdiomReadings | null): string =>
  eumhun ? eumhun.map(formatEumhunSlot).join(" · ") : "";

/** 혼자 판 시간 초과: 따라 치기 안내 */
export const QUIZ_COPY_PROMPT = "정답을 한 번 따라 쳐 보세요";
/** 따라 치기를 틀렸을 때 */
export const QUIZ_COPY_RETRY_HINT = "정답을 그대로 쳐 보세요";
/** 혼자 판 정답 뒤 넘기기 안내(데스크톱) */
export const QUIZ_SKIP_ENTER_HINT = "Enter로 바로 넘기기";

/** 결과 화면 제목: 공동 우승이면 "A, B 우승!" */
export const quizWinnerHeadline = (winnerNames: readonly string[]): string =>
  winnerNames.length > 0 ? winnerNames.join(", ") + " 우승!" : "모두 수고했어요!";

/** 대기실 안내. 방장 혼자면 혼자서도 시작할 수 있다고 알려 준다 */
export const quizWaitingHint = (count: number, isHost: boolean): string => {
  if (count <= 0) return "방에 들어가는 중…";
  if (!isHost) return "방장이 게임을 시작하길 기다리는 중…";
  if (count === 1) return "혼자서도 바로 시작할 수 있어요. 친구를 초대하면 함께 할 수 있어요.";
  return "모두 모였어요! 시작 버튼을 눌러 게임을 시작해요.";
};

/** 방장 시작 버튼: 자리에 앉은 인원이 1명이면 혼자 시작 */
export const quizStartLabel = (seatedCount: number): string => (seatedCount <= 1 ? "혼자 시작하기" : "퀴즈 시작하기");

/** 정답 공개 줄: 혼자 판이면 이름 없이 "정답!" */
export const quizSolvedLabel = (solverName: string, solo: boolean): string => (solo ? "정답!" : solverName + " 정답!");

/** 시간 초과 줄. 혼자 판은 따라 치기로 넘어가므로 자동 진행 안내가 없다 */
export const quizTimeoutLabel = (solo: boolean): string =>
  solo ? "시간 초과예요" : "아무도 못 맞혔어요 · 다음 문제로 넘어가요";

/** 늦게 들어와 이번 판을 구경하는 사람에게 보여 줄 안내 */
export const QUIZ_SPECTATOR_NOTICE = "이번 판은 구경 중이에요. 다음 판부터 함께해요!";

/** 경기 화면 참가자 스트립 열 배치 */
export const quizPlayerGridClass = (playerCount: number): string => {
  if (playerCount <= 1) return "grid-cols-1 mx-auto w-full max-w-[12rem]";
  if (playerCount === 2) return "grid-cols-2";
  if (playerCount === 3) return "grid-cols-3";
  return "grid-cols-2 sm:grid-cols-4";
};

export interface QuizSoloSummary {
  playerId: string;
  total: number;
  correct: number;
  missed: number;
  score: number;
  noHintCount: number;
  avgElapsedMs: number | null;
}

/** 혼자 판 결과 요약: 맞힌 개수는 기록(records), 점수·노힌트는 내 플레이어 정보에서 */
export const quizSoloSummary = (game: Pick<QuizGame, "players" | "records" | "totalQuestions">): QuizSoloSummary | null => {
  const player = game.players[0];
  if (!player) return null;
  const solved = game.records.filter((r) => r.solvedBy === player.id);
  const correct = solved.length;
  const total = Math.max(game.totalQuestions, game.records.length);
  const elapsed = solved.reduce((sum, r) => sum + (r.elapsedMs ?? 0), 0);
  return {
    playerId: player.id,
    total,
    correct,
    missed: total - correct,
    score: player.score,
    noHintCount: player.noHintCount,
    avgElapsedMs: correct > 0 ? elapsed / correct : null,
  };
};

/** 혼자 판 결과 제목 */
export const quizSoloHeadline = ({ total, correct }: { total: number; correct: number }): string => {
  if (correct <= 0) return "아쉬워요! 다시 도전해 봐요";
  if (correct >= total) return total + "문제 모두 정답!";
  return total + "문제 중 " + correct + "문제 정답!";
};

/** 혼자 판 결과의 다시 하기: 그새 친구가 들어왔으면 다음 판은 함께 */
export const quizSoloRematchLabel = (seatedCount: number): string =>
  seatedCount >= 2 ? "친구와 함께 다시 하기" : "다시 도전하기";

export type ReviewTab = "missed" | "all";

/** 복습 리스트 필터: missed = 내가 못 맞힌 문제(시간 초과 + 남이 맞힌 문제), all = 전체 */
export const filterReviewRecords = (
  records: readonly QuizQuestionRecord[],
  tab: ReviewTab,
  meId: string,
): QuizQuestionRecord[] => {
  if (tab === "all") return [...records];
  return records.filter((r) => r.solvedBy !== meId);
};
