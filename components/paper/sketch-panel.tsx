import type { ComponentProps, ElementType, ReactNode } from "react";

type Tone = "ink" | "soft" | "dashed";

const toneClass: Record<Tone, string> = { ink: "", soft: "sketch-soft", dashed: "sketch-dashed" };

/**
 * 손그림 테두리 패널. 흔들리는 선은 장식용 span(.sketch-line)에만 필터를 걸어 글자는 또렷하게 둔다.
 * tone: ink(진한 연필, 기본) · soft(옅은 선) · dashed(빈 자리 표시)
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
      <span aria-hidden className="sketch-line" />
      {double && <span aria-hidden className="sketch-line sketch-line-2" />}
      {children}
    </Tag>
  );
}

export function SketchRule({ className = "" }: { className?: string }) {
  return <hr aria-hidden className={`sketch-rule ${className}`} />;
}
