"use client";

import { useId, useRef, type ComponentType, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref } from "react";
import { ArrowLeftIcon } from "@/components/paper/icons";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel, SketchRule } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { withPreview } from "@/lib/auth/preview";
import { SETTINGS_SECTIONS, settingsHeadingId, type SettingsSectionId } from "@/lib/settings/sections";
import { FOCUSABLE_SELECTOR, nextFocusIndex } from "@/lib/ui/focus-trap";
import { SoundSettings } from "./sound-settings";
import { ThemeSettings } from "./theme-settings";

/** 칸 id → 내용. 새 설정 칸은 lib/settings/sections.ts 에 한 줄 + 여기 한 줄 */
const SECTION_BODY: Record<SettingsSectionId, ComponentType> = {
  sound: SoundSettings,
  theme: ThemeSettings,
};

/** 열린 대화상자 안에서 Tab/Shift+Tab 이 끝에서 반대쪽 끝으로 돌게 한다 */
const trapTab = (e: KeyboardEvent<HTMLDialogElement>) => {
  if (e.key !== "Tab") return;
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getClientRects().length > 0,
  );
  const next = nextFocusIndex(items.indexOf(document.activeElement as HTMLElement), items.length, e.shiftKey);
  e.preventDefault();
  items[next]?.focus();
};

/**
 * 설정 창(네이티브 <dialog>, showModal 로 연다). 열고 닫는 일은 SettingsButton 이 맡는다.
 * 모바일: 화면 아래에 붙는 시트. 데스크톱: 헤더 오른쪽 아래에 뜨는 작은 창.
 */
export function SettingsDialog({
  id,
  preview,
  onRequestClose,
  onClose,
  dialogRef,
}: {
  id: string;
  preview: boolean;
  /** 닫기 버튼·바깥 누르기·내 정보 링크 */
  onRequestClose: () => void;
  /** 실제로 닫혔을 때(Esc 포함) */
  onClose?: () => void;
  dialogRef?: Ref<HTMLDialogElement>;
}) {
  const titleId = useId();
  const pressedOutside = useRef(false);
  const onBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (pressedOutside.current && e.target === e.currentTarget) onRequestClose();
    pressedOutside.current = false;
  };

  return (
    <dialog
      ref={dialogRef}
      id={id}
      aria-modal="true"
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={trapTab}
      onPointerDown={(e) => (pressedOutside.current = e.target === e.currentTarget)}
      onClick={onBackdrop}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-none w-full max-w-none overflow-visible border-0 bg-transparent px-2 pt-0 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-fg backdrop:bg-fg/35 lg:top-17 lg:right-[max(2rem,calc((100vw-72rem)/2+2rem))] lg:bottom-auto lg:left-auto lg:w-[26rem] lg:p-0 lg:backdrop:bg-fg/15"
    >
      <SketchPanel as="div" className="font-sans">
        <div className="flex max-h-[80dvh] flex-col gap-4 overflow-y-auto p-5 lg:max-h-[calc(100dvh-6rem)] lg:p-6">
          {/* 모바일 시트 손잡이 */}
          <span aria-hidden className="mx-auto -mt-2 block h-1 w-10 rounded-full bg-border lg:hidden" />
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className={`${titleClass} text-3xl`}>
              설정
            </h2>
            <Keycap size="sm" onClick={onRequestClose} className="font-medium">
              닫기
            </Keycap>
          </div>

          {SETTINGS_SECTIONS.map((section) => (
            <SettingsSection key={section.id} id={section.id} title={section.title} description={section.description}>
              <SectionBody id={section.id} />
            </SettingsSection>
          ))}

          <SketchRule />
          <KeycapLink
            href={withPreview("/me", preview)}
            size="sm"
            onClick={onRequestClose}
            className="w-full justify-between font-medium"
          >
            내 정보
            <ArrowLeftIcon className="h-4 w-4 rotate-180" />
          </KeycapLink>
        </div>
      </SketchPanel>
    </dialog>
  );
}

function SectionBody({ id }: { id: SettingsSectionId }) {
  const Body = SECTION_BODY[id];
  return <Body />;
}

/** 설정 창의 한 칸: 손글씨 제목 + 설명 + 내용 */
function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: SettingsSectionId;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const headingId = settingsHeadingId(id);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h3 id={headingId} className={`${titleClass} text-2xl`}>
          {title}
        </h3>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}
