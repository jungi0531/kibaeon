/** 공통 클래스. 테마 토큰만 쓴다(그라데이션·글로우 없음) */
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg";

export const buttonClass = (variant: "primary" | "secondary" = "secondary", extra = "") =>
  [
    "inline-flex items-center justify-center rounded-xl border px-4 py-3 text-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 lg:py-4",
    variant === "primary" ? "border-fg bg-fg text-bg" : "border-border bg-bg hover:border-fg",
    focus,
    extra,
  ].join(" ");

export const textFieldClass =
  "w-full rounded-xl border border-border bg-bg px-4 py-3 text-lg outline-none placeholder:text-muted focus:border-fg lg:text-xl";

export const linkClass = `rounded-md text-sm text-muted hover:text-fg ${focus}`;
