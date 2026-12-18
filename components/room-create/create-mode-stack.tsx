"use client";

import type { ReactNode } from "react";
import { CREATE_MODES, type CreateMode } from "@/lib/lobby/create-card";

/**
 * 로비 방 만들기 시트: 세 모드의 폼을 같은 그리드 칸에 겹쳐 둔다.
 * 칸 높이는 늘 셋 중 가장 큰 폼이 정하므로(화면 폭·로그인 상태가 달라도 자동) 탭을 바꿔도
 * 아래 버튼·방 목록이 움직이지 않는다. 고르지 않은 폼은 invisible + inert + aria-hidden 으로
 * 보이지도, 포커스·입력·스크린리더에 잡히지도 않는다. 폼은 계속 마운트되어 고른 옵션도 유지된다.
 */
export function CreateModeStack({ active, panels }: { active: CreateMode; panels: Record<CreateMode, ReactNode> }) {
  return (
    <div data-create-stack className="grid">
      {CREATE_MODES.map((mode) => {
        const on = mode === active;
        return (
          <div
            key={mode}
            data-mode-layer={mode}
            className={`flex min-w-0 flex-col [grid-area:1/1] ${on ? "" : "invisible"}`.trim()}
            inert={!on}
            aria-hidden={on ? undefined : true}
          >
            {panels[mode]}
          </div>
        );
      })}
    </div>
  );
}
