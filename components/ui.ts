/** 공통 클래스. 테마 토큰만 쓴다(그라데이션·글로우 없음). 버튼은 빈티지 키캡 모양 */
import { keycapClass } from "./paper/keycap-class";

export const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg";

export const buttonClass = (variant: "primary" | "secondary" = "secondary", extra = "") =>
  keycapClass(variant === "primary" ? "primary" : "default", "md", `lg:min-h-14 lg:text-lg ${extra}`);

export const textFieldClass = "paper-field w-full px-4 py-3 text-lg outline-none lg:text-xl";

export const linkClass = `inline-flex items-center gap-1 rounded-md text-sm text-muted hover:text-fg ${focus}`;

/** 손글씨 제목 */
export const titleClass = "font-hand font-bold leading-tight [word-spacing:-0.15em]";

/** 작은 칸(통계 등): 옅은 연필 테두리 */
export const cellClass = "rounded-lg border-2 border-border bg-surface";
