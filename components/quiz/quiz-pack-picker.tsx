"use client";

import { QUIZ_PACKS, QUIZ_PACK_META, type QuizPack } from "@/lib/quiz/config";

/**
 * 사자성어 분류 팩 3개(전체·KBS 빈출·입문·기본) 선택. 문제 수 고르기와 같은 모양.
 * compact: 방 만들기 시트처럼 높이가 빠듯한 곳에서 설명 줄을 빼고(설명은 title 로) 간격을 줄인다.
 */
export function QuizPackPicker({
  value,
  onChange,
  label = "사자성어 팩",
  compact = false,
}: {
  value: QuizPack;
  onChange: (pack: QuizPack) => void;
  label?: string;
  compact?: boolean;
}) {
  return (
    <div className={"flex min-w-0 flex-col " + (compact ? "gap-1.5" : "gap-2")}>
      <span className="text-sm font-semibold">{label}</span>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
        {QUIZ_PACKS.map((pack) => {
          const checked = pack === value;
          const meta = QUIZ_PACK_META[pack];
          return (
            <button
              key={pack}
              type="button"
              role="radio"
              aria-checked={checked}
              data-testid={"quiz-pack-" + pack}
              title={meta.detail}
              onClick={() => onChange(pack)}
              className={
                "cursor-pointer rounded-lg border-2 px-1.5 py-2 text-center font-sans text-plain-sm font-semibold break-keep transition-colors select-none " +
                (checked
                  ? "border-fg bg-surface text-fg shadow-[0_2px_0_var(--color-fg)]"
                  : "border-border bg-bg/60 text-muted hover:border-muted")
              }
            >
              {meta.shortLabel}
            </button>
          );
        })}
      </div>
      {!compact && (
        <p data-testid="quiz-pack-detail" className="truncate font-sans text-plain-xs text-muted">
          {QUIZ_PACK_META[value].detail}
        </p>
      )}
    </div>
  );
}
