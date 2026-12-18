"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { keycapClass, type KeycapSize, type KeycapVariant } from "./keycap-class";

// 키 소리는 루트의 KeycapSound 가 모든 .keycap 에 대해 낸다.
// 모서리 각인(N·J·P·Enter 등)은 헷갈린다는 의견으로 뺐다.

type Common = { variant?: KeycapVariant; size?: KeycapSize; className?: string; children: ReactNode };

export function Keycap({ variant, size, className = "", children, type = "button", ...rest }: Common & ComponentProps<"button">) {
  return (
    <button type={type} className={keycapClass(variant, size, className)} {...rest}>
      {children}
    </button>
  );
}

export function KeycapLink({
  variant,
  size,
  className = "",
  children,
  disabled = false,
  ...rest
}: Common & ComponentProps<typeof Link> & { disabled?: boolean }) {
  if (disabled) {
    return (
      <span role="link" aria-disabled="true" className={keycapClass(variant, size, className)}>
        {children}
      </span>
    );
  }
  return (
    <Link className={keycapClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}
