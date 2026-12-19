/** 벽 뚫기 화면 문구(순수). 짧고 친근한 해요체 */
import type { CrashInfo, WallMode } from "./engine";

export const WALL_COPY = {
  title: "벽 뚫기",
  intro: "다가오는 종이 벽에서 바른 표기의 문을 쳐서 뚫고 지나가요.",
  metaDescription: "다가오는 종이 벽의 문 가운데 맞춤법·표준어·외래어 바른 표기를 쳐서 뚫고 지나가는 혼자 하는 타자 게임이에요.",
  howAuto: "문 글자와 똑같이 치면 엔터 없이 바로 지나가요.",
  howTypo: "중간 오타는 괜찮아요. 지우고 다시 치면 돼요.",
  howBoss: "10번째 벽마다 보스 벽! 뚫으면 하트를 하나 돌려받아요.",
  packTitle: "어떤 벽을 뚫을까요?",
  start: "시작하기",
  inputLabel: "문 글자 입력",
  inputPlaceholder: "바른 표기를 쳐요",
  deadHint: "맞는 문이 없어요. 지우고 다시 쳐 봐요",
  firstWallHint: "바른 표기를 쳐서 문을 지나가요",
  skipHint: "Enter·Space 또는 화면을 눌러 넘겨요",
  correctLabel: "바른 표기",
  bossBadge: "보스 벽",
  bestTitle: "내 최고 기록",
  bestEmpty: "아직 기록이 없어요. 첫 벽을 뚫어 봐요!",
  newBest: "새 최고 기록이에요!",
  reviewTitle: "부딪힌 벽 복습 노트",
  reviewEmpty: "부딪힌 벽이 하나도 없어요. 멋져요!",
  again: "한 판 더",
  backToPacks: "팩 다시 고르기",
  quit: "그만하기",
  savedMissedPrefix: "지난번 틀린 벽",
  practiceNote: "다시 도전은 연습이라 하트가 줄지 않아요.",
  bossCleared: "보스 돌파",
} as const;

export const crashHeadline = (crash: CrashInfo): string => {
  if (crash.final) return "하트를 다 썼어요";
  return crash.typed === null ? "벽이 먼저 닿았어요" : "쿵! 다른 문이었어요";
};

export const wallNumberLabel = (n: number, boss: boolean): string => `${n}번째 벽${boss ? " · 보스" : ""}`;

export const heartsLabel = (hearts: number, max: number): string => `하트 ${max}개 중 ${hearts}개 남음`;

export const resultHeadline = ({ mode, cleared }: { mode: WallMode; cleared: number }): string => {
  if (mode === "retry") return `다시 도전 끝! ${cleared}장을 뚫었어요`;
  return cleared === 0 ? "첫 벽부터 다시 가 봐요" : `벽 ${cleared}장을 뚫었어요`;
};

export const retryButtonLabel = (count: number): string => `틀린 벽 ${count}장만 다시 도전`;
