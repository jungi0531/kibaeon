import type { ReactNode } from "react";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";

/**
 * 내 정보(/me) 페이지의 한 칸. 손글씨 제목(h2) + 손그림 패널.
 * 꾸미기 탭의 "내 캐릭터"·"타건음", 내 기록 탭의 "내 기록"·"필사 달력"이 이 틀을 쓴다.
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
    <SketchPanel aria-labelledby={id} className={`flex flex-col gap-4 p-5 lg:gap-5 lg:p-8 ${className}`}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className={`${titleClass} text-2xl break-keep lg:text-3xl`}>
          {title}
        </h2>
        {description && <p className="text-sm text-muted lg:text-base">{description}</p>}
      </div>
      {children}
    </SketchPanel>
  );
}

/**
 * 칸 안의 작은 묶음(소제목 h3). 내 캐릭터 칸의 "캐릭터 고르기"·"닉네임 바꾸기"처럼 쓴다.
 * 모자·안경·키캡 스킨 같은 꾸밈이 생기면 이 묶음을 하나씩 더하고, 고른 것은 캐릭터 무대에 얹는다.
 */
export function CustomizeBlock({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h3 id={id} className={`${titleClass} text-xl lg:text-2xl`}>
          {title}
        </h3>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}
