"use client";

/**
 * NEXUSHUB UI KIT
 * Small, shared building blocks so every screen has the same header, stat
 * tiles, dialogs, menus and empty states. Styling comes from the tokens and
 * component classes in globals.css (.btn, .panel, .field, .eyebrow …).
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

/* -------------------------------------------------------------------------- */
/* Motion presets — one family for the whole app                              */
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
  /** Short path under the title, e.g. "~/developer/projects" */
  path?: ReactNode;
  /** Buttons on the right (wrap under the title on phones) */
  actions?: ReactNode;
  /** Optional row under the header (filters, search) */
  children?: ReactNode;
}

/** One header for every workspace screen: mono title, path, actions. */
export function PageHeader({ title, path, actions, children }: PageHeaderProps) {
  return (
    <header className="mb-6 md:mb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0" data-build>
          <h1 className="truncate font-mono text-[20px] font-medium leading-tight tracking-tight text-ink sm:text-2xl">
            <DecryptText text={title} />
          </h1>
          {path && <p className="mt-1 truncate font-mono text-xs text-ink-3">{path}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* DecryptText — a title resolves from noise, left to right, once per session */
/* -------------------------------------------------------------------------- */

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_/<>#$%";
const seenTitles = new Set<string>();

/**
 * Scrambles for ~420ms on the first visit to a screen in a session, then
 * never again (screens are visited many times a day; the effect is a
 * first-time moment, not a toll). Mono glyphs keep the width fixed, so
 * nothing shifts. Screen readers get the final text only.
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
    <span aria-label={text}>
      <span aria-hidden>{shown}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* StatTile — compact readout, as in the original                             */
/* -------------------------------------------------------------------------- */

interface StatTileProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  /** Accent the value (one tile per row at most) */
  accent?: boolean;
  loading?: boolean;
  /** Kept for older call sites; not shown */
  hint?: ReactNode;
  /** Makes the whole tile a link to the screen behind the number */
  href?: string;
}

export function StatTile({ label, value, icon: Icon, accent, loading, href }: StatTileProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">{label}</span>
        {Icon && (
          <Icon
            className={`h-3.5 w-3.5 shrink-0 transition-colors ${accent ? "text-signal" : "text-ink-3 group-hover/stat:text-signal"}`}
            strokeWidth={1.75}
            aria-hidden
          />
        )}
      </div>
      {loading ? (
        <div className="skeleton mt-3 h-6 w-16" />
      ) : (
        <div
          className={`mt-2.5 whitespace-nowrap font-mono text-[22px] leading-none tabular-nums tracking-tight ${
            accent ? "text-signal" : "text-ink"
          }`}
        >
          {value}
        </div>
      )}
    </>
  );
  const cls = "group/stat panel spot block rounded-[var(--radius-md)] p-4 transition-colors hover:border-line-strong";
  return href ? (
    <Link href={href} data-build className={`${cls} card-link`} aria-label={`${label}: open`}>
      {body}
    </Link>
  ) : (
    <div data-build className={cls}>
      {body}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* EmptyState                                                                 */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="panel flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-[var(--radius-md)] border border-line bg-surface-2">
        <Icon className="h-5 w-5 text-ink-2" strokeWidth={1.5} aria-hidden />
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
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
/* Dialog — centred modal on desktop, draggable bottom sheet on phones        */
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
        className={`material dialog-stagger flex max-h-[min(92dvh,900px)] w-full flex-col overflow-hidden outline-none ${SIZE[size]} rounded-t-[18px] sm:rounded-[var(--radius-lg)]`}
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

        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 pb-4 pt-2 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold leading-snug text-ink">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-sm text-ink-2">
                {description}
              </p>
            )}
          </div>
          <button type="button" onClick={close} className="btn btn-ghost btn-icon btn-sm -mr-2" aria-label="Close">
            <X />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>

        {footer && (
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line bg-[color-mix(in_oklch,var(--surface-0)_35%,transparent)] px-5 py-4 sm:flex-row sm:justify-end sm:px-6 [&>.btn]:w-full sm:[&>.btn]:w-auto">
            {footer}
          </div>
        )}
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Menu — small origin-aware dropdown (row actions)                            */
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
            className={`material material-menu absolute top-[calc(100%+6px)] z-50 min-w-[188px] overflow-hidden rounded-[var(--radius-md)] p-1 ${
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
                  className={`flex min-h-9 w-full items-center gap-2.5 rounded-[var(--radius-xs)] px-2.5 text-left text-[13px] outline-none transition-colors focus-visible:bg-surface-3 disabled:opacity-40 ${
                    item.danger
                      ? "text-signal hover:bg-signal-soft focus-visible:bg-signal-soft"
                      : "text-ink hover:bg-surface-3"
                  }`}
                >
                  {item.icon && <item.icon className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />}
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
/* Confirm — replaces window.confirm() with an in-app dialog                  */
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
      <div className="text-sm leading-relaxed text-ink-2">{body}</div>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Status helpers                                                             */
/* -------------------------------------------------------------------------- */

export const PRIORITY_STYLE: Record<string, string> = {
  urgent: "text-signal border-[color-mix(in_oklch,var(--signal)_35%,transparent)] bg-signal-soft",
  high: "text-[var(--warning)] border-[color-mix(in_oklch,var(--warning)_30%,transparent)] bg-[color-mix(in_oklch,var(--warning)_10%,transparent)]",
  medium: "text-ink-2 border-line-strong bg-surface-2",
  low: "text-ink-3 border-line bg-transparent",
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
