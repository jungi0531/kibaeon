import type { ReactNode } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";

/**
 * 내 정보(/me) 페이지의 한 칸. 손글씨 제목 + 손그림 패널.
 * 꾸미기(옷 입히기) 같은 칸이 늘어나면 이 틀로 하나씩 더한다.
 */
export function MyRoomSection({
  id,
  title,
  description,
  className = "",
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <SketchPanel aria-labelledby={id} className={`flex flex-col gap-4 p-5 lg:p-6 ${className}`}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className={`${titleClass} text-2xl lg:text-3xl`}>
          {title}
        </h2>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </SketchPanel>
  );
}
