"use client";

import { useRef, useSyncExternalStore, type ComponentType, type KeyboardEvent } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/paper/icons";
import { keycapClass } from "@/components/paper/keycap-class";
import { settingsHeadingId } from "@/lib/settings/sections";
import { getServerThemeMode, getThemeMode, setThemeMode, subscribeThemeMode, type ThemeMode } from "@/lib/theme";
import { radioKeyIndex } from "@/lib/ui/radio-group";

const OPTIONS: readonly { mode: ThemeMode; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { mode: "system", label: "시스템", Icon: MonitorIcon },
  { mode: "light", label: "라이트", Icon: SunIcon },
  { mode: "dark", label: "다크", Icon: MoonIcon },
];

/**
 * 화면 테마 3단 세그먼트(라디오 그룹). 고르면 바로 저장하고, 적용은 ThemeSync 가 구독해서 한다.
 * 고른 칸은 눌린 키캡(가라앉음 + 그림자 없음) + 진한 글자로, 나머지는 떠 있는 키캡 + 옅은 글자로 구분한다.
 */
export function ThemeSettings() {
  const mode = useSyncExternalStore(subscribeThemeMode, getThemeMode, getServerThemeMode);
  const selected = OPTIONS.findIndex((o) => o.mode === mode);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = radioKeyIndex(e.key, selected, OPTIONS.length);
    if (next === null) return;
    e.preventDefault();
    setThemeMode(OPTIONS[next].mode);
    buttons.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-labelledby={settingsHeadingId("theme")} onKeyDown={onKeyDown} className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ mode: option, label, Icon }, i) => {
        const checked = i === selected;
        return (
          <button
            key={option}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            data-pressed={checked}
            onClick={() => setThemeMode(option)}
            className={keycapClass(
              checked ? "primary" : "default",
              "sm",
              `min-w-0 flex-col gap-0.5 px-1 font-medium ${checked ? "" : "text-muted"}`,
            )}
          >
            <Icon className="h-5 w-5" />
            <span className="whitespace-nowrap">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
