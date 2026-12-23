"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

/** Pulls its child a little toward the pointer. For the one main action on a page. */
export function Magnetic({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const pull = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !ref.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = ref.current.getBoundingClientRect();
    const x = (e.clientX - box.left - box.width / 2) * 0.22;
    const y = (e.clientY - box.top - box.height / 2) * 0.32;
    (ref.current.firstElementChild as HTMLElement).style.translate = `${x}px ${y}px`;
  };
  const release = () => {
    const child = ref.current?.firstElementChild as HTMLElement | undefined;
    if (child) child.style.translate = "";
  };
  return (
    <span ref={ref} onPointerMove={pull} onPointerLeave={release} className={`magnetic inline-flex ${className}`}>
      {children}
    </span>
  );
}
