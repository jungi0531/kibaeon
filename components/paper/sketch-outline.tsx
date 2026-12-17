"use client";

import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { sketchRectPath, sketchRulePath } from "@/lib/ui/sketch-path";

const MARGIN = 6;
const RULE_MARGIN = 4;

type Size = { w: number; h: number } | null;

/** 부모 요소의 크기를 재서 그 크기에 맞는 손그림 경로를 그린다. 재기 전에는 곧은 CSS 테두리(대체)를 보여 준다 */
function useParentSize(): [RefObject<SVGSVGElement | null>, Size] {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => {
      const w = parent.offsetWidth;
      const h = parent.offsetHeight;
      setSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

const seedOf = (id: string, salt: number): number => {
  let h = salt;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  return h >>> 0;
};

export function SketchOutline({ double }: { double: boolean }) {
  const id = useId();
  const [ref, size] = useParentSize();
  const ready = size !== null && size.w > 0 && size.h > 0;
  const box = ready ? size.w + MARGIN * 2 : 0;
  const boxH = ready ? size.h + MARGIN * 2 : 0;
  const d = ready ? sketchRectPath(size.w, size.h, seedOf(id, 3), { margin: MARGIN }) : "";
  const d2 = ready && double ? sketchRectPath(size.w, size.h, seedOf(id, 11), { margin: MARGIN, inset: 1.5, amplitude: 1.8 }) : "";
  const style = ready
    ? { left: -MARGIN, top: -MARGIN, width: box, height: boxH }
    : { left: 0, top: 0, right: 0, bottom: 0 };
  const viewBox = ready ? "0 0 " + box + " " + boxH : undefined;
  return (
    <>
      <svg
        ref={ref}
        aria-hidden
        focusable="false"
        className="sketch-line sketch-svg"
        data-ready={ready ? "" : undefined}
        style={style}
        viewBox={viewBox}
      >
        {ready && <path className="sketch-stroke" d={d} strokeWidth={2} />}
      </svg>
      {double && (
        <svg
          aria-hidden
          focusable="false"
          className="sketch-line sketch-line-2 sketch-svg"
          data-ready={ready ? "" : undefined}
          style={style}
          viewBox={viewBox}
        >
          {ready && <path className="sketch-stroke" d={d2} strokeWidth={1.5} fill="none" />}
        </svg>
      )}
    </>
  );
}

export function SketchRuleLine({ className = "" }: { className?: string }) {
  const id = useId();
  const [ref, size] = useParentSize();
  const ready = size !== null && size.w > 0;
  return (
    <svg
      ref={ref}
      aria-hidden
      focusable="false"
      className={"sketch-rule sketch-svg " + className}
      data-ready={ready ? "" : undefined}
      style={{ height: RULE_MARGIN * 2, marginTop: -RULE_MARGIN, marginBottom: -RULE_MARGIN }}
      viewBox={ready ? "0 0 " + size.w + " " + RULE_MARGIN * 2 : undefined}
      preserveAspectRatio="none"
    >
      {ready && (
        <path className="sketch-rule-stroke" d={sketchRulePath(size.w, seedOf(id, 5), RULE_MARGIN)} strokeWidth={2} fill="none" />
      )}
    </svg>
  );
}
