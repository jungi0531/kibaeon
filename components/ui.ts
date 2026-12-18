/** 공통 클래스. 테마 토큰만 쓴다(그라데이션·글로우 없음). 버튼은 빈티지 키캡 모양 */
import { keycapClass } from "./paper/keycap-class";

export const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg";

export const buttonClass = (variant: "primary" | "secondary" = "secondary", extra = "") =>
  keycapClass(variant === "primary" ? "primary" : "default", "md", `lg:min-h-14 lg:text-lg ${extra}`);

/** 입력칸 틀(글꼴 없음). 글자는 읽기 쉬운 본문 글꼴: 일반은 textFieldClass, 코드는 font-mono 를 더한다 */
export const textFieldBase = "paper-field w-full px-4 py-3 text-plain-lg font-normal outline-none lg:text-plain-xl";

export const textFieldClass = `${textFieldBase} font-sans`;

/** 머리말 작은 키캡. 손글씨는 글자 폭이 넓어 390px 에서도 한 줄에 들어가도록 모바일에서만 좁힌다 */
export const headerKeycapClass = (extra = "") =>
  keycapClass("default", "sm", `whitespace-nowrap max-sm:px-2.5 max-sm:text-xs ${extra}`.trim());

export const linkClass = `inline-flex items-center gap-1 rounded-md text-sm text-muted hover:text-fg ${focus}`;

/** 손글씨 제목 */
export const titleClass = "font-hand font-bold leading-tight [word-spacing:-0.15em]";

/** 작은 칸(통계 등): 옅은 연필 테두리 */
export const cellClass = "rounded-lg border-2 border-border bg-surface";
