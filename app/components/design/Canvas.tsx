"use client";

/**
 * CANVAS: the live story in a frame you can resize.
 *
 * The frame is a real page (/design-preview), so breakpoints, dialogs and
 * toasts react to the frame's width, not the window's. A width that doesn't
 * fit is scaled down to fit; the frame itself loads once and is told what to
 * show from then on.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ExternalLink, Laptop, Maximize, RotateCcw, Smartphone, Tablet, type LucideIcon } from "lucide-react";
import { MASKS, useThemeStore } from "@/lib/store/theme-store";
import type { Args } from "@/lib/design/csf";
import { isLibraryMessage, type PreviewTheme, type RenderMessage } from "@/lib/design/messages";

/** null means "as wide as the canvas" */
const WIDTHS: { label: string; width: number | null; icon: LucideIcon }[] = [
  { label: "Phone", width: 390, icon: Smartphone },
  { label: "Tablet", width: 820, icon: Tablet },
  { label: "Laptop", width: 1280, icon: Laptop },
  { label: "Fit", width: null, icon: Maximize },
];

const MIN_WIDTH = 280;
const HANDLE = 20; // px kept free on each side for the resize handle

interface CanvasProps {
  storyId: string;
  title: string;
  args: Args;
  onEvent: (name: string, detail: string) => void;
}

export default function Canvas({ storyId, title, args, onEvent }: CanvasProps) {
  const siteTheme = useThemeStore((s) => s.resolvedTheme);
  const [ownTheme, setOwnTheme] = useState<PreviewTheme | null>(null);
  const theme = ownTheme ?? siteTheme;
  const [width, setWidth] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);
  const [dragging, setDragging] = useState(false);

  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  // The first address only; later stories arrive by message
  const [src] = useState(() => `/design-preview?story=${storyId}&theme=${theme}`);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setRoom({ width: entry.contentRect.width, height: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !isLibraryMessage(e)) return;
      if (e.data.kind === "nexus:ready") setReady(true);
      if (e.data.kind === "nexus:event") onEvent(e.data.name, e.data.detail);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onEvent]);

  useEffect(() => {
    if (!ready) return;
    const message: RenderMessage = { kind: "nexus:render", storyId, args, theme, run };
    frame.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [ready, storyId, args, theme, run]);

  // "Fit" uses every pixel; a set width leaves room for the handle
  const free = Math.max(MIN_WIDTH, room.width - (width === null ? 0 : HANDLE * 2));
  const shown = width ?? room.width;
  const scale = Math.min(1, free / Math.max(1, shown));

  /** Drag from the right edge. The frame is centred, so it grows by twice the distance. */
  const drag = useRef({ x: 0, width: 0 });
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, width: Math.min(shown, room.width - HANDLE * 2) };
    setDragging(true);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const next = drag.current.width + (e.clientX - drag.current.x) * 2;
    setWidth(Math.round(Math.min(room.width - HANDLE * 2, Math.max(MIN_WIDTH, next))));
  };
  const stopDrag = () => setDragging(false);
  const onHandleKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
    if (!step) return;
    e.preventDefault();
    setWidth(Math.round(Math.min(1920, Math.max(MIN_WIDTH, shown + step))));
  };

  return (
    <section aria-label="Preview" className="panel overflow-hidden" data-build>
      <div className="flex h-12 items-center gap-1 border-b border-line px-2 pointer-coarse:h-14">
        <div className="hidden items-center gap-1 md:flex" role="group" aria-label="Preview width">
          {WIDTHS.map((w) => (
            <ToolButton key={w.label} label={w.label} pressed={width === w.width} onClick={() => setWidth(w.width)}>
              <w.icon />
            </ToolButton>
          ))}
        </div>
        <span className="px-2 font-mono text-[14.5px] tabular-nums text-ink-3">
          {Math.round(shown)}px{scale < 0.995 && ` at ${Math.round(scale * 100)}%`}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {/* The canvas can wear another board colour than the site */}
          <div role="group" aria-label="Preview board colour" className="mr-1 flex">
            {MASKS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setOwnTheme(m.id)}
                aria-pressed={theme === m.id}
                aria-label={`Preview on a ${m.label.toLowerCase()} board`}
                title={`${m.label} board`}
                className="grid h-10 w-8 place-items-center pointer-coarse:h-11"
              >
                <span data-theme={m.id} className={`block h-4 w-4 rounded-[2px] bg-surface-0 outline-solid outline-offset-1 ${theme === m.id ? "outline-2 outline-gold" : "outline-1 outline-line-strong"}`} />
              </button>
            ))}
          </div>
          <ToolButton label="Replay from the start" onClick={() => setRun((r) => r + 1)}>
            <RotateCcw />
          </ToolButton>
          <a
            href={`/design-preview?story=${storyId}&theme=${theme}`}
            target="_blank"
            rel="noopener"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Open on its own page"
            title="Open on its own page"
          >
            <ExternalLink />
          </a>
        </div>
      </div>

      <div
        ref={stage}
        className="relative h-[min(62dvh,460px)] overflow-hidden bg-surface-0 lg:h-[clamp(320px,calc(100dvh-500px),760px)] 2xl:h-[clamp(360px,calc(100dvh-334px),1100px)]"
      >
        {width !== null && <div className="absolute inset-0 bg-surface-3" aria-hidden />}
        <iframe
          ref={frame}
          src={src}
          title={`${title}, live preview`}
          className={`absolute left-1/2 top-0 origin-top bg-background ${width === null ? "" : "shadow-[0_0_0_1px_var(--line-strong)]"} ${dragging ? "pointer-events-none" : ""}`}
          style={{
            width: width === null ? "100%" : shown,
            height: room.height / scale || "100%",
            transform: `translateX(-50%) scale(${scale})`,
          }}
        />
        {/* The handle sits just outside the frame's right edge; on "Fit" it waits inside */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Preview width in pixels"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={1920}
          aria-valuenow={Math.round(shown)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onKeyDown={onHandleKey}
          className="group/handle absolute top-0 hidden h-full w-5 cursor-ew-resize touch-none place-items-center md:grid"
          style={{ left: `min(calc(50% + ${(shown * scale) / 2}px), calc(100% - ${HANDLE}px))` }}
        >
          <span
            className={`h-10 w-1 rounded-full transition-colors ${dragging ? "bg-gold" : "bg-ink-3 group-hover/handle:bg-gold"}`}
          />
        </div>
      </div>
    </section>
  );
}

function ToolButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`btn btn-ghost btn-icon btn-sm ${pressed ? "!bg-surface-3 !text-ink" : ""}`}
    >
      {children}
    </button>
  );
}
