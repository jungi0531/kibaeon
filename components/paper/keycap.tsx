"use client";

import Link from "next/link";
import type { ComponentProps, PointerEvent, ReactNode } from "react";
import { playKeySound, prepareSound } from "@/lib/sound";
import { keycapClass, type KeycapSize, type KeycapVariant } from "./keycap-class";

/** 누를 때 키 소리(소리 설정이 꺼져 있으면 조용) */
const pressSound = (e: PointerEvent<HTMLElement>) => {
  if (e.button !== 0) return;
  prepareSound();
  playKeySound();
};

function Content({ legend, children }: { legend?: string; children: ReactNode }) {
  return (
    <>
      {legend && (
        <span aria-hidden className="keycap-legend">
          {legend}
        </span>
      )}
      {children}
    </>
  );
}

type Common = { variant?: KeycapVariant; size?: KeycapSize; legend?: string; className?: string; children: ReactNode };

export function Keycap({ variant, size, legend, className = "", children, onPointerDown, type = "button", ...rest }: Common & ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={keycapClass(variant, size, className)}
      onPointerDown={(e) => {
        if (!e.currentTarget.disabled) pressSound(e);
        onPointerDown?.(e);
      }}
      {...rest}
    >
      <Content legend={legend}>{children}</Content>
    </button>
  );
}

export function KeycapLink({
  variant,
  size,
  legend,
  className = "",
  children,
  disabled = false,
  onPointerDown,
  ...rest
}: Common & ComponentProps<typeof Link> & { disabled?: boolean }) {
  if (disabled) {
    return (
      <span role="link" aria-disabled="true" className={keycapClass(variant, size, className)}>
        <Content legend={legend}>{children}</Content>
      </span>
    );
  }
  return (
    <Link
      className={keycapClass(variant, size, className)}
      onPointerDown={(e) => {
        pressSound(e);
        onPointerDown?.(e);
      }}
      {...rest}
    >
      <Content legend={legend}>{children}</Content>
    </Link>
  );
}
