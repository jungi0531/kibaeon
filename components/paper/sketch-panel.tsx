import type { ComponentProps, ElementType, ReactNode } from "react";
import { SketchOutline, SketchRuleLine } from "./sketch-outline";

type Tone = "ink" | "soft" | "dashed";

const toneClass: Record<Tone, string> = { ink: "", soft: "sketch-soft", dashed: "sketch-dashed" };

/**
 * 패널. 손그림(연필) 테두리는 큰 패널(tone="ink")에만 쓴다. 흔들리는 선은 장식용 SVG(.sketch-line)에만 그려 글자는 또렷하다.
 * 안쪽 작은 칸(soft: 옅은 곧은 선, dashed: 빈 자리 점선)은 흔들림 없는 얇은 CSS 테두리.
 */
export function SketchPanel<T extends ElementType = "section">({
  as,
  tone = "ink",
  double = tone === "ink",
  className = "",
  children,
  ...rest
}: {
  as?: T;
  tone?: Tone;
  /** 살짝 어긋난 두 번째 옅은 선 */
  double?: boolean;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<T>, "as" | "className" | "children">) {
  const Tag: ElementType = as ?? "section";
  return (
    <Tag className={`sketch ${toneClass[tone]} ${className}`} {...rest}>
      {tone === "ink" && <SketchOutline double={double} />}
      {children}
    </Tag>
  );
}

export function SketchRule({ className = "" }: { className?: string }) {
  return <SketchRuleLine className={className} />;
}
