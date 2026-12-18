"use client";

import { Keycap } from "@/components/paper/keycap";

/** 로그인 사용자의 출석 저장이 실패했을 때 필사 카드 곁에 차분히 알린다. 필사 흐름은 막지 않는다 */
export function SaveFailedNotice({ onRetry, retrying = false }: { onRetry: () => void; retrying?: boolean }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-dashed border-danger/60 px-3 py-2"
    >
      <p className="text-sm text-muted">출석 도장을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.</p>
      <Keycap size="sm" onClick={onRetry} disabled={retrying} aria-busy={retrying || undefined}>
        {retrying ? "저장하는 중…" : "다시 저장"}
      </Keycap>
    </div>
  );
}
