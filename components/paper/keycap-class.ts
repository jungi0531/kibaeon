/** 키캡 클래스(서버·클라이언트 어디서나). 모양은 globals.css 의 .keycap */
export type KeycapVariant = "primary" | "default";
export type KeycapSize = "sm" | "md" | "lg";

const sizeClass: Record<KeycapSize, string> = {
  sm: "min-h-9 px-3 py-1.5 text-sm",
  md: "min-h-12 px-4 py-2.5 text-base",
  lg: "min-h-14 px-5 py-3 text-lg lg:min-h-16",
};

export const keycapClass = (variant: KeycapVariant = "default", size: KeycapSize = "md", extra = "") =>
  ["keycap", variant === "primary" ? "keycap-primary" : "", sizeClass[size], extra].filter(Boolean).join(" ");
