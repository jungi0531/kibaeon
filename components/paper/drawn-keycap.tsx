/**
 * 순수 CSS 로 그린 작은 키캡 소품(로고 마크·떠다니는 장식·빈 자리 표시).
 * 윗면 + 옆면(아래쪽 두꺼운 테두리), 글자는 손글씨 폰트.
 */
export function DrawnKeycap({
  label,
  className = "",
  tone = "key",
  mono = false,
}: {
  label: string;
  className?: string;
  tone?: "key" | "accent" | "ghost";
  /** 영문·숫자 각인(Esc, 방 코드)은 고정폭 글꼴 */
  mono?: boolean;
}) {
  const face =
    tone === "accent" ? "bg-key-primary border-fg" : tone === "ghost" ? "bg-transparent border-muted border-dashed" : "bg-key border-fg";
  const edge = tone === "ghost" ? "" : tone === "accent" ? "shadow-[0_3px_0_var(--color-key-primary-edge)]" : "shadow-[0_3px_0_var(--color-key-edge)]";
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center rounded-[6px] border-2 leading-none font-bold ${mono ? "font-mono" : "font-hand"} text-fg ${face} ${edge} ${className}`}
    >
      {label}
    </span>
  );
}
