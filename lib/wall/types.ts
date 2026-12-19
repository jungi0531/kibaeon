/** 벽 뚫기 어법 데이터 타입(순수) */

/** 분류 팩 */
export type WallCategory = "spelling" | "standard" | "loanword";
/** 인트로에서 고르는 팩(전체 포함) */
export type WallPack = "all" | WallCategory;

export const WALL_CATEGORIES: readonly WallCategory[] = ["spelling", "standard", "loanword"];
export const WALL_PACKS: readonly WallPack[] = ["all", "spelling", "standard", "loanword"];

export const WALL_PACK_LABEL: Record<WallPack, string> = {
  all: "전체",
  spelling: "맞춤법",
  standard: "표준어",
  loanword: "외래어",
};

/** 벽 한 장(문제). options 에 answer 가 정확히 한 번 들어 있다. 문 순서는 게임이 섞는다 */
export interface WallQuestion {
  id: string;
  category: WallCategory;
  /** 바른 표기 */
  answer: string;
  /** 모든 선택지(일반 벽 2개, 보스 벽 3개) */
  options: readonly string[];
  /** 한 줄 이유(60자 이내, 직접 작성) */
  rule: string;
  /** 보스 벽(3지선다) */
  boss: boolean;
  /** 예비: 문맥이 필요한 문제의 빈칸 문장. MVP 데이터에는 쓰지 않는다 */
  context?: string;
}

export const isWallPack = (value: unknown): value is WallPack =>
  typeof value === "string" && (WALL_PACKS as readonly string[]).includes(value);
