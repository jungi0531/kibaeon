/**
 * 퀴즈 결과 순위 계산(동점 타이브레이커) 및 파티 칭호 부여(순수 함수).
 */
import type { QuizPlayer, QuizQuestionRecord } from "./engine";
import { formatElapsedSec } from "./view";

export interface RankedQuizPlayer extends QuizPlayer {
  rank: number;
  isMe: boolean;
  winner: boolean;
  avgElapsedMs: number | null;
}

const avgMsOf = (p: QuizPlayer): number =>
  p.correctCount > 0 ? p.totalCorrectElapsedMs / p.correctCount : Number.POSITIVE_INFINITY;

const comparePlayers = (a: QuizPlayer, b: QuizPlayer): number => {
  if (b.score !== a.score) return b.score - a.score;
  if (b.noHintCount !== a.noHintCount) return b.noHintCount - a.noHintCount;
  const avgA = avgMsOf(a);
  const avgB = avgMsOf(b);
  if (avgA !== avgB) return avgA - avgB;
  return 0;
};

/** 순위 계산: 총점 → 노힌트(+2점) 정답 수 → 평균 정답 속도. 모두 같으면 공동 순위 */
export const rankQuizPlayers = (players: readonly QuizPlayer[], meId: string): RankedQuizPlayer[] => {
  const indexed = players.map((p, i) => ({ p, i }));
  indexed.sort((a, b) => comparePlayers(a.p, b.p) || a.i - b.i);

  const result: RankedQuizPlayer[] = [];
  for (let i = 0; i < indexed.length; i += 1) {
    const cur = indexed[i].p;
    const prev = i > 0 ? indexed[i - 1].p : null;
    const rank = prev && comparePlayers(prev, cur) === 0 ? result[i - 1].rank : i + 1;
    result.push({
      ...cur,
      rank,
      isMe: cur.id === meId,
      winner: rank === 1 && cur.score > 0,
      avgElapsedMs: cur.correctCount > 0 ? cur.totalCorrectElapsedMs / cur.correctCount : null,
    });
  }
  return result;
};

/** 우승자(공동 1위 포함, 점수 0점은 제외) id 목록 */
export const quizWinnerIds = (ranked: readonly RankedQuizPlayer[]): string[] =>
  ranked.filter((p) => p.winner).map((p) => p.id);

export type QuizTitleKind = "fastest" | "noHint" | "passionate";

export interface QuizTitleAssignment {
  kind: QuizTitleKind;
  label: string;
  playerId: string;
  detail: string;
}

/**
 * 파티 칭호 계산 (조건 충족 시에만 노출):
 * - 최속 정답: 정답 1개 이상 중 가장 빠른 단일 정답자
 * - 노힌트 장인: 노힌트(+2점) 정답 1개 이상 중 최다
 * - 열정 추리왕: 오답 시도 3회 이상 중 최다
 */
export const computeQuizTitles = (
  players: readonly QuizPlayer[],
  records: readonly QuizQuestionRecord[],
): QuizTitleAssignment[] => {
  const titles: QuizTitleAssignment[] = [];

  // 1. 최속 정답
  let fastest: { playerId: string; elapsedMs: number } | null = null;
  for (const r of records) {
    if (r.solvedBy === null || r.elapsedMs === null) continue;
    if (!fastest || r.elapsedMs < fastest.elapsedMs) {
      fastest = { playerId: r.solvedBy, elapsedMs: r.elapsedMs };
    }
  }
  if (fastest) {
    titles.push({
      kind: "fastest",
      label: "최속 정답",
      playerId: fastest.playerId,
      detail: formatElapsedSec(fastest.elapsedMs),
    });
  }

  // 2. 노힌트 장인
  const noHintCandidates = players.filter((p) => p.noHintCount >= 1);
  if (noHintCandidates.length > 0) {
    const best = [...noHintCandidates].sort(
      (a, b) => b.noHintCount - a.noHintCount || b.score - a.score || avgMsOf(a) - avgMsOf(b),
    )[0];
    titles.push({
      kind: "noHint",
      label: "노힌트 장인",
      playerId: best.id,
      detail: String(best.noHintCount) + "회",
    });
  }

  // 3. 열정 추리왕
  const wrongCandidates = players.filter((p) => p.wrongCount >= 3);
  if (wrongCandidates.length > 0) {
    const best = [...wrongCandidates].sort((a, b) => b.wrongCount - a.wrongCount)[0];
    titles.push({
      kind: "passionate",
      label: "열정 추리왕",
      playerId: best.id,
      detail: String(best.wrongCount) + "회 시도",
    });
  }

  return titles;
};
