"use client";

/**
 * NEXUSHUB UI KIT
 * Small, shared building blocks so every screen has the same header, dialogs,
 * menus and empty states. Styling comes from the tokens and component classes
 * in globals.css (.btn, .panel, .plate, .field, .pad …).
 */

import Link from "next/link";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
  type PanInfo,
} from "motion/react";
import { X, type LucideIcon } from "lucide-react";
import { usePhone } from "@/hooks/useMediaQuery";
import type { BoardIcon } from "./icons";
import { TraceText } from "./TraceText";

/* -------------------------------------------------------------------------- */
/* Motion presets: one family for the whole app                              */
/* -------------------------------------------------------------------------- */

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

/** The single entrance used for a screen's first paint (header → body). */
export const enter = (delay = 0) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.42, ease: EASE_OUT, delay },
});

/* -------------------------------------------------------------------------- */
/* PageHeader                                                                 */
/* -------------------------------------------------------------------------- */

interface PageHeaderProps {
  /** Terminal-style title, e.g. "PROJECT_REPOSITORY" */
  title: string;
  /** One line under the title: a path, or a sentence about what's here */
  path?: ReactNode;
  /** Buttons on the right (under the title on phones) */
  actions?: ReactNode;
  /** Optional row under the header (filters, search) */
  children?: ReactNode;
}

/** Titles already drawn since the page loaded; see PageHeader. */
const drawnTitles = new Set<string>();

/**
 * One header for every workspace screen. The title is routed on like copper
 * the first time you visit a screen, then simply there: screens are opened
 * many times a day, so the effect is a first-time moment, not a toll.
 */
export function PageHeader({ title, path, actions, children }: PageHeaderProps) {
  const [draw] = useState(() => !drawnTitles.has(title));
  useEffect(() => void drawnTitles.add(title), [title]);
  return (
    <header className="mb-7 md:mb-9">
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end md:justify-between md:gap-x-8">
        <div className="min-w-0 md:flex-1 md:basis-[28rem]" data-build>
          <h1 data-trace-target className="w-fit max-w-full text-[clamp(1.625rem,0.95rem+2.6vw,2.875rem)] leading-[1.15] text-ink">
            <TraceText draw={draw}>{title}</TraceText>
          </h1>
          {path && <p className="mt-2 max-w-[62ch] text-[17px] text-ink-2">{path}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
      {children && <div className="mt-6">{children}</div>}
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* DecryptText: a title resolves from noise, left to right                    */
/* -------------------------------------------------------------------------- */

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_/<>#$%";
const seenTitles = new Set<string>();

/**
 * Scrambles for ~420ms the first time a text is shown, then never again.
 * Meant for mono type, whose equal widths keep the line from shifting.
 * Screen readers get the final text only.
 */
export function DecryptText({ text, duration = 420 }: { text: string; duration?: number }) {
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (seenTitles.has(text)) return;
    seenTitles.add(text);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const settled = Math.floor(p * text.length);
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        out += i < settled || c === " " ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      setShown(out);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setShown(text);
    };
  }, [text, duration]);

  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* StatTile: one number that matters, tapped off a trace                      */
/* -------------------------------------------------------------------------- */

interface StatTileProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  /** Turn the number to the signal colour (one per row at most) */
  accent?: boolean;
  loading?: boolean;
  /** Makes the whole thing a link to the screen behind the number */
  href?: string;
}

export function StatTile({ label, value, icon: Icon, accent, loading, href }: StatTileProps) {
  const body = (
    <>
      {loading ? (
        <span className="skeleton block h-9 w-20" />
      ) : (
        <span className={`block whitespace-nowrap font-trace text-[34px] leading-[36px] ${accent ? "text-signal" : "text-ink"}`}>{value}</span>
      )}
      <span className="mt-1.5 flex items-center gap-2 text-[15px] text-ink-2">
        {Icon && <Icon className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />}
        {label}
      </span>
    </>
  );
  // The trace on the left ends in a contact at the height of the number
  const cls = "relative block border-l-2 border-line-strong pb-1 pl-5";
  const contact = <span className={`absolute -left-[7px] top-3 h-3 w-3 rounded-full border-[3px] bg-surface-0 ${accent ? "border-signal" : "border-gold"}`} aria-hidden />;
  return href ? (
    <Link href={href} data-build className={`${cls} transition-colors hover:border-gold`}>
      {contact}
      {body}
    </Link>
  ) : (
    <div data-build className={cls}>
      {contact}
      {body}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* EmptyState: an unpopulated footprint, waiting for its part                 */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon | BoardIcon;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  const leads = Array.from({ length: 7 }, (_, i) => i);
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="flex items-stretch" aria-hidden>
        {[0, 1].map((side) => (
          <div key={side} className={`flex flex-col justify-evenly ${side ? "order-3" : ""}`}>
            {leads.map((i) => (
              <span key={i} className="block h-1.5 w-3.5 bg-gold-deep" />
            ))}
          </div>
        ))}
        <div className="footprint order-2 mx-1 grid h-28 w-28 place-items-center text-ink-3">
          <Icon className="h-8 w-8" strokeWidth={1.75} />
        </div>
      </div>
      <h3 className="mt-6 font-trace text-[22px] leading-tight text-ink">{title}</h3>
      {body && <p className="mt-2 max-w-[46ch] text-ink-2">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Focus trap + scroll lock shared by Dialog and the mobile nav               */
/* -------------------------------------------------------------------------- */

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onEscape?: () => void,
) {
  useEffect(() => {
    if (!active) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const node = ref.current;

    // Focus the first field (or the panel) once it's mounted
    const t = window.setTimeout(() => {
      const first =
        node?.querySelector<HTMLElement>("[data-autofocus]") ??
        node?.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? node)?.focus({ preventScroll: true });
    }, 30);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onEscape?.();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    // Lock page scroll without the scrollbar-width jump
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey, true);

    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [active, ref, onEscape]);
}

/* -------------------------------------------------------------------------- */
/* Dialog: centred modal on desktop, draggable bottom sheet on phones         */
/* -------------------------------------------------------------------------- */

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}

const SIZE: Record<NonNullable<DialogProps["size"]>, string> = {
  sm: "sm:max-w-[420px]",
  md: "sm:max-w-[560px]",
  lg: "sm:max-w-[760px]",
  xl: "sm:max-w-[1040px]",
};

const noopSubscribe = () => () => {};

export function Dialog({ open, onClose, title, description, children, footer, size = "md" }: DialogProps) {
  // Portals need document; false on the server, true once hydrated.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <DialogInner
          onClose={onClose}
          title={title}
          description={description}
          footer={footer}
          size={size}
        >
          {children}
        </DialogInner>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function DialogInner({
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: Omit<DialogProps, "open">) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const phone = usePhone();
  const reduce = useReducedMotion();
  const dragControls = useDragControls();
  const close = useCallback(() => onClose(), [onClose]);
  useFocusTrap(ref, true, close);

  // Flick or drag the sheet down past a third of its height to dismiss
  const onDragEnd = (_: unknown, info: PanInfo) => {
    const h = ref.current?.offsetHeight ?? 400;
    if (info.offset.y > h / 3 || info.velocity.y > 600) close();
  };

  const sheet = phone && !reduce;

  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-6">
      <motion.div
        className="scrim absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.16 } }}
        transition={{ duration: 0.2 }}
        onClick={close}
        aria-hidden
      />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={`material dialog-stagger relative flex max-h-[min(92dvh,900px)] w-full flex-col overflow-hidden outline-none [--cut:20px] cut ${SIZE[size]}`}
        style={{ paddingBottom: phone ? "var(--safe-bottom)" : undefined }}
        initial={sheet ? { y: "100%" } : { opacity: 0, scale: 0.97, y: 6 }}
        animate={sheet ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
        exit={
          sheet
            ? { y: "100%", transition: { duration: 0.24, ease: EASE_DRAWER } }
            : { opacity: 0, scale: 0.98, transition: { duration: 0.14 } }
        }
        transition={sheet ? { duration: 0.42, ease: EASE_DRAWER } : { duration: 0.24, ease: EASE_OUT }}
        drag={sheet ? "y" : false}
        dragListener={false}
        dragControls={dragControls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.05, bottom: 0.9 }}
        onDragEnd={onDragEnd}
      >
        {/* Grab handle (phones) — the only place a drag starts, so content can scroll */}
        {sheet && (
          <div
            className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
            onPointerDown={(e) => dragControls.start(e)}
            aria-hidden
          >
            <span className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
        )}

        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-2 sm:pt-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-trace text-[22px] leading-tight text-ink">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1.5 text-[15px] text-ink-2">
                {description}
              </p>
            )}
          </div>
          <button type="button" onClick={close} className="btn btn-ghost btn-icon btn-sm -mr-2" aria-label="Close">
            <X />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">{children}</div>

        {footer && (
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line px-6 py-4 sm:flex-row sm:justify-end [&>.btn]:w-full sm:[&>.btn]:w-auto">
            {footer}
          </div>
        )}
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Menu: small origin-aware dropdown (row actions)                              */
/* -------------------------------------------------------------------------- */

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function Menu({
  trigger,
  items,
  label,
  align = "end",
}: {
  trigger: ReactNode;
  items: (MenuItem | "divider")[];
  label: string;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const els = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
        const i = els.indexOf(document.activeElement as HTMLElement);
        const next = e.key === "ArrowDown" ? (i + 1) % els.length : (i - 1 + els.length) % els.length;
        els[next]?.focus();
      }
    };
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    window.setTimeout(() => listRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus(), 10);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
      >
        {trigger}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={listRef}
            role="menu"
            aria-label={label}
            className={`material absolute top-[calc(100%+6px)] z-50 min-w-[208px] overflow-hidden rounded-[var(--radius-sm)] py-1.5 ${
              align === "end" ? "right-0 origin-top-right" : "left-0 origin-top-left"
            }`}
            initial={{ opacity: 0, scale: 0.96, y: -2 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
          >
            {items.map((item, i) =>
              item === "divider" ? (
                <div key={`d${i}`} className="my-1 h-px bg-line" role="separator" />
              ) : (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={`flex min-h-10 w-full items-center gap-3 px-3.5 text-left text-[15px] outline-none transition-colors focus-visible:bg-surface-3 disabled:opacity-40 ${
                    item.danger
                      ? "text-signal hover:bg-signal-soft focus-visible:bg-signal-soft"
                      : "text-ink hover:bg-surface-3"
                  }`}
                >
                  {item.icon && <item.icon className="h-4 w-4 shrink-0" aria-hidden />}
                  {item.label}
                </button>
              ),
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Confirm: replaces window.confirm() with an in-app dialog                   */
/* -------------------------------------------------------------------------- */

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Delete",
  onConfirm,
  onClose,
  busy,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={onConfirm} disabled={busy} data-autofocus>
            {busy ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-ink-2">{body}</div>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Status helpers                                                             */
/* -------------------------------------------------------------------------- */

export const PRIORITY_STYLE: Record<string, string> = {
  urgent: "text-signal border-current font-semibold",
  high: "text-warning border-current",
  medium: "text-ink-2 border-line-strong",
  low: "text-ink-3 border-line",
};

export function relativeTime(iso: string | null | undefined) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const abs = Math.abs(diff);
  const m = Math.round(abs / 60000);
  const h = Math.round(abs / 3600000);
  const d = Math.round(abs / 86400000);
  const future = diff < 0;
  const fmt = (n: number, unit: string) => (future ? `in ${n}${unit}` : `${n}${unit} ago`);
  if (m < 1) return "just now";
  if (m < 60) return fmt(m, "m");
  if (h < 24) return fmt(h, "h");
  if (d < 30) return fmt(d, "d");
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
