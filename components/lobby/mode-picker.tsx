"use client";

import { BoltIcon, PeopleIcon } from "@/components/paper/icons";
import { seriesLabel } from "@/lib/duel/series";

export type RoomMode = "duel" | "battery";

export const ROOM_MODES: readonly { id: RoomMode; label: string; detail: string }[] = [
  { id: "duel", label: "맞대결", detail: `${seriesLabel()} · 2명` },
  { id: "battery", label: "배터리 쟁탈전", detail: "파티전 · 2~4명" },
];

/** 코드로 참가할 때 모드에 맞는 방 주소 */
export const joinPathFor = (mode: RoomMode, code: string): string => `/${mode}/${code}`;

/** 방 만들기·방 참가 위의 모드 선택: 종이 카드 두 장 중 하나를 고르는 라디오 그룹 */
export function ModePicker({
  value,
  onChange,
  name,
  legend = "모드 선택",
}: {
  value: RoomMode;
  onChange: (mode: RoomMode) => void;
  name: string;
  legend?: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div role="radiogroup" aria-label={legend} className="grid grid-cols-2 gap-2 lg:gap-3">
        {ROOM_MODES.map((m) => {
          const checked = m.id === value;
          const Icon = m.id === "battery" ? BoltIcon : PeopleIcon;
          return (
            <label
              key={m.id}
              data-testid={`mode-${m.id}`}
              data-checked={checked || undefined}
              className={`flex cursor-pointer flex-col items-center gap-0.5 min-w-0 rounded-lg border-2 px-2.5 py-2.5 text-center transition-colors select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg sm:items-start sm:px-3 sm:text-left lg:gap-1 lg:px-4 lg:py-3 ${
                checked ? "border-fg bg-surface shadow-[0_2px_0_var(--color-fg)]" : "border-border bg-bg/60 text-muted hover:border-muted"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={m.id}
                checked={checked}
                onChange={() => onChange(m.id)}
                className="sr-only"
              />
              <span className="flex items-center gap-1.5">
                <Icon className={`hidden h-4 w-4 shrink-0 sm:block lg:h-5 lg:w-5 ${checked ? "text-accent" : ""}`} />
                <span className={`font-hand text-lg leading-tight font-bold whitespace-nowrap lg:text-2xl ${checked ? "text-fg" : ""}`}>{m.label}</span>
                {/* 고른 표시: 데스크톱은 이름 오른쪽 점, 모바일은 카드 테두리·그림자로만 */}
                <span
                  aria-hidden
                  className={`ml-1 hidden h-3.5 w-3.5 rounded-full border-2 sm:inline-block ${checked ? "border-fg bg-accent" : "border-border bg-transparent"}`}
                />
              </span>
              <span className="text-[11px] whitespace-nowrap sm:text-xs lg:text-sm">{m.detail}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
