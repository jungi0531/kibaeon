"use client";

import { QUIZ_QUESTION_COUNTS, type QuizQuestionCount } from "@/lib/quiz/config";

/** 문제 수 프리셋 3개(10·20·30문제) 선택 */
export function QuizCountPicker({
  value,
  onChange,
  label = "문제 수",
}: {
  value: QuizQuestionCount;
  onChange: (count: QuizQuestionCount) => void;
  label?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-semibold">{label}</span>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
        {QUIZ_QUESTION_COUNTS.map((count) => {
          const checked = count === value;
          return (
            <button
              key={count}
              type="button"
              role="radio"
              aria-checked={checked}
              data-testid={"quiz-count-" + count}
              onClick={() => onChange(count)}
              className={
                "cursor-pointer rounded-lg border-2 px-2 py-2 text-center font-sans text-plain-sm font-semibold transition-colors select-none " +
                (checked
                  ? "border-fg bg-surface text-fg shadow-[0_2px_0_var(--color-fg)]"
                  : "border-border bg-bg/60 text-muted hover:border-muted")
              }
            >
              {count}문제
            </button>
          );
        })}
      </div>
    </div>
  );
}
