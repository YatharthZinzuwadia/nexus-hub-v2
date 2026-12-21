"use client";

/**
 * DASHBOARD SHELL — the frame around every signed-in screen.
 *
 *  ≥1280px  wide sidebar with labels and groups
 *  768–1279 icon rail; labels appear as tooltips
 *  <768px   top bar + bottom tab bar (thumb reach) + full "More" sheet
 *
 * The shell lives in app/(workspace)/layout.tsx, so it does not re-mount (or
 * re-animate) when moving between screens.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Bot,
  CheckSquare,
  Command,
  Cpu,
  FolderGit2,
  FolderOpen,
  LayoutGrid,
  LogOut,
  Moon,
  MoreHorizontal,
  Search,
  Sun,
  Terminal as TerminalIcon,
  User,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { useThemeStore } from "@/lib/store/theme-store";
import { useUIStore } from "@/lib/store/ui-store";
import { useAgentStore } from "@/lib/agent/store";
import { useIsClient } from "@/hooks/useMediaQuery";
import { createClient } from "@/lib/supabase/client";
import CommandBar from "../agent/CommandBar";
import { EASE_DRAWER, useFocusTrap } from "../ui/kit";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  code: string;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Workspace",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutGrid, code: "01" },
      { label: "Projects", href: "/projects", icon: FolderGit2, code: "02" },
      { label: "Tasks", href: "/tasks", icon: CheckSquare, code: "03" },
      { label: "Files", href: "/files", icon: FolderOpen, code: "04" },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { label: "Agents", href: "/agents", icon: Workflow, code: "05" },
      { label: "Co-Pilot", href: "/copilot", icon: Bot, code: "06" },
    ],
  },
  {
    title: "You",
    items: [
      { label: "Profile", href: "/profile", icon: User, code: "07" },
      { label: "Design System", href: "/design", icon: Cpu, code: "08" },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);
/** The four destinations that earn a slot in the phone tab bar */
const TAB_ITEMS = ["/dashboard", "/projects", "/tasks", "/agents"].map(
  (h) => ALL_ITEMS.find((i) => i.href === h)!,
);

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/* -------------------------------------------------------------------------- */

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuthStore();
  const [moreOpen, setMoreOpen] = useState(false);
  const openCommand = useUIStore((s) => s.openCommand);
  // Runs live in localStorage, so badges wait for hydration to avoid a mismatch.
  const isClient = useIsClient();
  const runningCount = useAgentStore((s) => s.runs.filter((r) => r.status === "running" || r.status === "applying").length);
  const pendingCount = useAgentStore((s) => s.runs.filter((r) => r.status === "awaiting-approval").length);
  const runningAgents = isClient ? runningCount : 0;
  const pendingApprovals = isClient ? pendingCount : 0;

  // Close the phone "More" sheet whenever the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMoreOpen(false);
  }

  const handleLogout = async () => {
    try {
      await createClient().auth.signOut();
      toast.success("Signed out");
      router.push("/login");
    } catch {
      toast.error("Couldn't sign out. Try again.");
    }
  };

  const isGuest = Boolean(user?.is_anonymous);
  const displayName =
    (user?.user_metadata?.name as string | undefined) || (isGuest ? "Guest" : user?.email?.split("@")[0]) || "Developer";
  const current = ALL_ITEMS.find((i) => isActive(pathname, i.href));
  const agentBadge = runningAgents || pendingApprovals;
  const railTip = useRailTooltip();

  return (
    <div className="relative min-h-dvh bg-background text-foreground">
      <a
        href="#main"
        className="btn btn-primary fixed left-3 top-3 z-[400] -translate-y-24 focus-visible:translate-y-0"
      >
        Skip to content
      </a>

      {/* ------------------------------------------------------------------ */}
      {/* Sidebar: rail on md/lg, wide on xl                                  */}
      {/* ------------------------------------------------------------------ */}
      <aside
        aria-label="Primary"
        onPointerOver={railTip.show}
        onPointerLeave={railTip.hide}
        onFocus={railTip.show}
        onBlur={railTip.hide}
        className="fixed inset-y-0 left-0 z-40 hidden w-[var(--shell-rail)] flex-col border-r border-line bg-surface-0 md:flex xl:w-[var(--shell-wide)]"
      >
        <Link
          href="/dashboard"
          className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-[22px] xl:px-5"
          aria-label="NexusHub home"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-signal text-signal-ink shadow-[var(--glow-red)]">
            <TerminalIcon className="h-4 w-4" strokeWidth={2.25} />
          </span>
          <span className="hidden min-w-0 xl:block">
            <span className="block font-mono text-[13px] font-semibold tracking-[0.18em] text-ink">
              NEXUS<span className="text-signal">HUB</span>
            </span>
            <span className="block font-mono text-[10px] tracking-[0.14em] text-ink-3">WORKSPACE · V2</span>
          </span>
        </Link>

        {/* Command trigger: full search field on xl, icon on the rail */}
        <div className="px-3 pt-4 xl:px-4">
          <button
            type="button"
            onClick={() => openCommand()}
            data-tip="Command bar  ⌘K"
            className="group relative flex h-10 w-full items-center justify-center gap-2.5 rounded-[var(--radius-sm)] border border-line bg-surface-1 text-ink-3 transition-colors hover:border-line-strong hover:text-ink-2 xl:justify-start xl:px-3"
            aria-label="Open command bar"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="hidden flex-1 text-left text-[13px] xl:block">Ask or jump…</span>
            <span className="kbd hidden xl:inline-flex">⌘K</span>
          </button>
        </div>

        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-4 xl:px-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="mb-5 last:mb-0">
              <p className="eyebrow mb-2 hidden px-3 xl:block">{group.title}</p>
              <div className="mx-auto mb-2 h-px w-6 bg-line xl:hidden" aria-hidden />
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <SidebarLink
                      item={item}
                      active={isActive(pathname, item.href)}
                      badge={item.href === "/agents" ? agentBadge : 0}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-line p-3 xl:p-4">
          <div className="flex items-center gap-3 xl:mb-3">
            <Avatar name={displayName} />
            <div className="hidden min-w-0 flex-1 xl:block">
              <p className="truncate text-[13px] font-medium text-ink">{displayName}</p>
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-3">
                <span className="status-dot bg-success" /> {isGuest ? "Guest session" : "Online"}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-col items-center gap-1 xl:mt-0 xl:flex-row">
            <ThemeToggle className="xl:flex-1" />
            <button
              type="button"
              onClick={handleLogout}
              className="group btn btn-ghost btn-icon btn-sm relative xl:w-auto xl:flex-1 xl:px-3"
              aria-label="Sign out"
              data-tip="Sign out"
            >
              <LogOut />
              <span className="hidden xl:inline">Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ------------------------------------------------------------------ */}
      {/* Main column                                                        */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex min-h-dvh flex-col md:pl-[var(--shell-rail)] xl:pl-[var(--shell-wide)]">
        {/* Phone top bar */}
        <header className="material-bar sticky top-0 z-30 flex h-[var(--topbar-h)] items-center gap-2 border-b border-line px-4 pt-[env(safe-area-inset-top)] md:hidden">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5" aria-label="NexusHub home">
            <span className="grid h-7 w-7 place-items-center rounded-[var(--radius-xs)] bg-signal text-signal-ink">
              <TerminalIcon className="h-3.5 w-3.5" strokeWidth={2.25} />
            </span>
            <span className="truncate font-mono text-xs font-semibold tracking-[0.16em] text-ink">
              {current ? current.label.toUpperCase() : "NEXUSHUB"}
            </span>
          </Link>
          <div className="ml-auto flex items-center">
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => openCommand()} aria-label="Open command bar">
              <Search />
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="flex-1 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+24px)] pt-6 outline-none md:pb-12 md:pt-10"
        >
          {children}
        </main>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Phone tab bar                                                       */}
      {/* ------------------------------------------------------------------ */}
      <nav
        aria-label="Primary"
        className="material-bar fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[var(--safe-bottom)] md:hidden"
      >
        <ul className="grid h-[var(--tabbar-h)] grid-cols-5">
          {TAB_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-full flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors active:scale-95 ${
                    active ? "text-ink" : "text-ink-3"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="tab-indicator"
                      className="absolute top-0 h-[2px] w-8 rounded-full bg-signal"
                      transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                    />
                  )}
                  <span className="relative">
                    <item.icon className={`h-5 w-5 ${active ? "text-signal" : ""}`} strokeWidth={active ? 2 : 1.75} />
                    {item.href === "/agents" && agentBadge > 0 && (
                      <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-signal ring-2 ring-surface-0" />
                    )}
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              aria-controls="more-sheet"
              className={`flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] font-medium active:scale-95 ${
                moreOpen ? "text-ink" : "text-ink-3"
              }`}
            >
              <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} />
              More
            </button>
          </li>
        </ul>
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <MoreSheet
            pathname={pathname}
            displayName={displayName}
            isGuest={isGuest}
            onClose={() => setMoreOpen(false)}
            onLogout={handleLogout}
          />
        )}
      </AnimatePresence>

      {railTip.node}
      <CommandBar />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function SidebarLink({ item, active, badge }: { item: NavItem; active: boolean; badge: number }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={item.label}
      data-tip={item.label}
      className={`group relative flex h-10 items-center justify-center gap-3 rounded-[var(--radius-sm)] text-[13.5px] transition-colors active:scale-[0.98] xl:justify-start xl:px-3 ${
        active ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface-1 hover:text-ink"
      }`}
    >
      {active && (
        <motion.span
          layoutId="nav-indicator"
          className="absolute -left-3 top-2 bottom-2 w-[3px] rounded-r-full bg-signal xl:-left-4"
          transition={{ type: "spring", bounce: 0, duration: 0.35 }}
        />
      )}
      <span className="relative">
        <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-signal" : ""}`} strokeWidth={active ? 2 : 1.75} />
        {badge > 0 && (
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-signal ring-2 ring-surface-0 xl:hidden" />
        )}
      </span>
      <span className="hidden flex-1 xl:block">{item.label}</span>
      {badge > 0 ? (
        <span className="hidden h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1.5 font-mono text-[10px] text-signal-ink xl:inline-flex">
          {badge}
        </span>
      ) : (
        <span className="hidden font-mono text-[10px] text-ink-3 xl:block">{item.code}</span>
      )}
    </Link>
  );
}

/**
 * Rail tooltips (md–lg). One fixed-position label for the whole rail, so the
 * scrolling nav can't clip it. Shows on hover and keyboard focus.
 */
function useRailTooltip() {
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const show = (e: React.SyntheticEvent) => {
    if (window.matchMedia("(min-width: 1280px), (hover: none)").matches) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
    if (!el) return setTip(null);
    const r = el.getBoundingClientRect();
    setTip({ label: el.dataset.tip!, top: r.top + r.height / 2 });
  };
  const hide = () => setTip(null);
  const node = (
    <AnimatePresence>
      {tip && (
        <motion.span
          role="presentation"
          key="tip"
          className="pointer-events-none fixed left-[calc(var(--shell-rail)+8px)] z-[60] -translate-y-1/2 whitespace-nowrap rounded-[var(--radius-xs)] border border-line bg-surface-3 px-2 py-1 text-xs text-ink shadow-[var(--elevation-2)]"
          style={{ top: tip.top }}
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
        >
          {tip.label}
        </motion.span>
      )}
    </AnimatePresence>
  );
  return { show, hide, node };
}

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/[\s._-]+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className="mx-auto grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-2 font-mono text-[11px] font-semibold text-ink xl:mx-0">
      {initials}
    </span>
  );
}

function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useThemeStore();
  const next = resolvedTheme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      className={`group btn btn-ghost btn-icon btn-sm relative md:max-xl:w-8 xl:w-auto xl:px-3 ${className}`}
      aria-label={`Switch to ${next} mode`}
      data-tip={`${next[0].toUpperCase()}${next.slice(1)} mode`}
    >
      {resolvedTheme === "dark" ? <Sun /> : <Moon />}
      <span className="hidden xl:inline">{resolvedTheme === "dark" ? "Light" : "Dark"}</span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Phone "More" sheet: every destination + account, slides from the tab bar   */
/* -------------------------------------------------------------------------- */

function MoreSheet({
  pathname,
  displayName,
  isGuest,
  onClose,
  onLogout,
}: {
  pathname: string;
  displayName: string;
  isGuest: boolean;
  onClose: () => void;
  onLogout: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onClose);
  const openCommand = useUIStore((s) => s.openCommand);

  return (
    <div className="fixed inset-0 z-[150] md:hidden">
      <motion.div
        className="absolute inset-0 bg-[oklch(0.08_0.01_20/0.55)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        ref={ref}
        id="more-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="All destinations"
        className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[16px] border-t border-line bg-surface-1 pb-[calc(var(--safe-bottom)+16px)]"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%", transition: { duration: 0.24, ease: EASE_DRAWER } }}
        transition={{ duration: 0.42, ease: EASE_DRAWER }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.8 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 600) onClose();
        }}
      >
        <div className="flex h-6 items-center justify-center" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-line-strong" />
        </div>
        <div className="flex items-center gap-3 px-5 pb-4">
          <Avatar name={displayName} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{displayName}</p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
              {isGuest ? "Guest session" : "Signed in"}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Close menu">
            <X />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            openCommand();
          }}
          className="mx-5 mb-4 flex h-12 w-[calc(100%-40px)] items-center gap-3 rounded-[var(--radius-sm)] border border-line bg-surface-2 px-4 text-sm text-ink-3"
        >
          <Command className="h-4 w-4" /> Ask an agent or jump…
        </button>

        {NAV_GROUPS.map((group, gi) => (
          <motion.div
            key={group.title}
            className="px-5 pb-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 + gi * 0.04, duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
          >
            <p className="eyebrow mb-2">{group.title}</p>
            <ul className="grid grid-cols-2 gap-2">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex h-14 items-center gap-3 rounded-[var(--radius-sm)] border px-3.5 text-sm transition-transform active:scale-[0.98] ${
                        active ? "border-signal/40 bg-signal-soft text-ink" : "border-line bg-surface-2 text-ink-2"
                      }`}
                    >
                      <item.icon className={`h-[18px] w-[18px] ${active ? "text-signal" : ""}`} strokeWidth={1.75} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        ))}

        <div className="px-5 pt-2">
          <button type="button" onClick={onLogout} className="btn btn-danger btn-lg w-full">
            <LogOut /> Sign out
          </button>
        </div>
      </motion.div>
    </div>
  );
}
