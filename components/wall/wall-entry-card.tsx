"use client";

import Link from "next/link";
import { WallIcon } from "@/components/paper/icons";
import { keycapClass } from "@/components/paper/keycap-class";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { WALL_COPY } from "@/lib/wall/copy";
import { WallHero } from "./wall-intro";

/** 로비의 "벽 뚫기" 입구: 손그림 미리보기 + 한 줄 소개 + 들어가기 */
export function WallEntryCard() {
  return (
    <SketchPanel aria-labelledby="wall-entry-title" className="flex flex-col gap-3 p-4 lg:p-5">
      <h2 id="wall-entry-title" className="flex items-center gap-2 font-hand text-xl font-bold">
        <WallIcon className="h-5 w-5" />
        {WALL_COPY.title}
      </h2>
      <WallHero sizes="(min-width: 1024px) 300px, 100vw" />
      <p className="font-sans text-plain-sm leading-relaxed break-keep text-fg">맞춤법·표준어·외래어 바른 표기를 쳐서 종이 벽을 뚫어요.</p>
      <Link href="/wall" className={keycapClass("primary", "sm", "w-full")} data-testid="lobby-wall">
        벽 뚫으러 가기
      </Link>
    </SketchPanel>
  );
}
