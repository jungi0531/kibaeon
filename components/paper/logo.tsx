import Link from "next/link";
import { DrawnKeycap } from "./drawn-keycap";

/** 손글씨 로고 "키배온" + 작은 키캡 마크 */
export function Logo({ href, className = "" }: { href: string; className?: string }) {
  return (
    <Link
      href={href}
      aria-label="키배온 처음으로"
      className={`inline-flex items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fg ${className}`}
    >
      <DrawnKeycap label="ㅋ" tone="accent" className="h-8 w-8 -rotate-6 text-2xl lg:h-9 lg:w-9 lg:text-[1.7rem]" />
      <span className="font-hand text-[2rem] leading-none font-bold tracking-normal whitespace-nowrap lg:text-[2.5rem]">키배온</span>
    </Link>
  );
}
