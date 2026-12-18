"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GearIcon } from "@/components/paper/icons";
import { keycapClass } from "@/components/paper/keycap-class";
import { FOCUSABLE_SELECTOR } from "@/lib/ui/focus-trap";
import { SettingsDialog } from "./settings-dialog";

/** 헤더의 "설정" 버튼 + 설정 창. 열면 창 안으로 포커스, 닫으면 이 버튼으로 돌아온다. 열린 동안 뒤 화면은 스크롤되지 않는다 */
export function SettingsButton({ preview }: { preview: boolean }) {
  const [open, setOpen] = useState(false);
  const dialogId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!open || !el) return;
    if (!el.open) el.showModal();
    el.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)?.focus();
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prevOverflow;
    };
  }, [open]);

  const requestClose = () => dialog.current?.close();
  const onClosed = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="설정"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        onClick={() => setOpen(true)}
        className={keycapClass("default", "sm", "gap-1.5 font-medium")}
      >
        <GearIcon className="h-4 w-4" />
        <span>설정</span>
      </button>
      <SettingsDialog id={dialogId} preview={preview} dialogRef={dialog} onRequestClose={requestClose} onClose={onClosed} />
    </>
  );
}
