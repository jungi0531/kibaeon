"use client";

import { BoltIcon, PeopleIcon, QuizIcon } from "@/components/paper/icons";
import { seriesLabel } from "@/lib/duel/series";
import type { CreateMode } from "@/lib/lobby/create-card";

export type RoomMode = CreateMode;

export const ROOM_MODES: readonly { id: RoomMode; label: string; detail: string; subtitle?: string }[] = [
  { id: "duel", label: "맞대결", detail: seriesLabel() + " · 2명" },
  { id: "battery", label: "배터리 쟁탈전", detail: "파티전 · 2~4명" },
  { id: "quiz", label: "단어 퀴즈전", detail: "혼자 또는 2~4명", subtitle: "뜻 보고 사자성어 맞히기" },
];

/** 코드로 참가할 때 모드에 맞는 방 주소 */
export const joinPathFor = (mode: RoomMode, code: string): string => "/" + mode + "/" + code;

const ICONS: Record<RoomMode, typeof PeopleIcon> = {
  duel: PeopleIcon,
  battery: BoltIcon,
  quiz: QuizIcon,
};

/** 방 만들기·방 참가 위의 모드 선택: 종이 카드 세 장 중 하나를 고르는 라디오 그룹 */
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
      <div role="radiogroup" aria-label={legend} className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:gap-3">
        {ROOM_MODES.map((m) => {
          const checked = m.id === value;
          const Icon = ICONS[m.id];
          return (
            <label
              key={m.id}
              data-testid={"mode-" + m.id}
              data-checked={checked || undefined}
              className={
                "flex cursor-pointer flex-row items-center justify-between gap-2 min-w-0 rounded-lg border-2 px-3 py-2.5 text-left transition-colors select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg sm:flex-col sm:items-start sm:justify-start sm:gap-1 lg:px-3.5 lg:py-3 " +
                (checked
                  ? "border-fg bg-surface shadow-[0_2px_0_var(--color-fg)]"
                  : "border-border bg-bg/60 text-muted hover:border-muted")
              }
            >
              <input
                type="radio"
                name={name}
                value={m.id}
                checked={checked}
                onChange={() => onChange(m.id)}
                className="sr-only"
              />
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon className={"h-4 w-4 shrink-0 lg:h-5 lg:w-5 " + (checked ? "text-accent" : "")} />
                <span className={"font-hand text-lg leading-tight font-bold whitespace-nowrap lg:text-xl " + (checked ? "text-fg" : "")}>
                  {m.label}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end sm:items-start">
                <span className="text-[11px] whitespace-nowrap sm:text-xs">{m.detail}</span>
                {m.subtitle && (
                  <span className="hidden text-[11px] leading-tight text-muted sm:inline">{m.subtitle}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
