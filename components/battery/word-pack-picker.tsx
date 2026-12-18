"use client";

import {
  BATTERY_WORD_PACKS,
  toggleBatteryWordPack,
  type BatteryWordPackId,
} from "@/lib/battery/words";

/** 배터리 쟁탈전 단어 모음 복수 선택(최소 1개 유지) */
export function WordPackPicker({
  value,
  onChange,
}: {
  value: readonly BatteryWordPackId[];
  onChange: (next: BatteryWordPackId[]) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">
        단어 모음 <span className="ml-1 text-xs font-normal text-muted">복수 선택</span>
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {BATTERY_WORD_PACKS.map((pack) => {
          const checked = value.includes(pack.id);
          return (
            <label
              key={pack.id}
              data-testid={`word-pack-${pack.id}`}
              data-checked={checked || undefined}
              className={`flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 px-2.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg ${
                checked
                  ? "border-fg bg-surface text-fg shadow-[0_2px_0_var(--color-fg)]"
                  : "border-border bg-bg/60 text-muted hover:border-muted"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onChange(toggleBatteryWordPack(value, pack.id))}
                className="sr-only"
              />
              <span
                aria-hidden
                className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full border-2 ${
                  checked ? "border-fg bg-accent" : "border-border bg-transparent"
                }`}
              />
              <span>{pack.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
