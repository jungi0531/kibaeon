/** 키캡 클래스(서버·클라이언트 어디서나). 모양은 globals.css 의 .keycap */
export type KeycapVariant = "primary" | "default";
export type KeycapSize = "sm" | "md" | "lg";

const sizeClass: Record<KeycapSize, string> = {
  // 아래 옆면(7px)이 위(1.5px)보다 두꺼워 글자가 윗면 가운데 오도록 아래 여백을 더 준다
  sm: "min-h-10 px-3.5 pt-1 pb-2.5 text-sm",
  md: "min-h-12 px-4 pt-2 pb-3.5 text-base",
  lg: "min-h-14 px-5 pt-2.5 pb-4 text-lg lg:min-h-16",
};

export const keycapClass = (variant: KeycapVariant = "default", size: KeycapSize = "md", extra = "") =>
  ["keycap", variant === "primary" ? "keycap-primary" : "", sizeClass[size], extra].filter(Boolean).join(" ");
