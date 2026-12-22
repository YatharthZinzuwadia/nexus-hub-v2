"use client";

/**
 * DASHBOARD SHELL — the frame around every signed-in screen.
 *
 *  ≥768px  the original floating rail: icons only, expands over the page
 *          on hover or keyboard focus
 *  <768px  top bar + bottom tab bar (thumb reach) + full "More" sheet
 *
 * The shell lives in app/(workspace)/layout.tsx, so it does not re-mount (or
 * re-animate) when moving between screens.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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
import { useSpotlight } from "@/hooks/useSpotlight";
import { useAgentBuild } from "../effects/AgentBuild";
import { useGoKeys } from "@/hooks/useGoKeys";
import { NAV_TARGETS } from "@/lib/agent/command";
import { createClient } from "@/lib/supabase/client";
import CommandBar from "../agent/CommandBar";
import { EASE_DRAWER, useFocusTrap } from "../ui/kit";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

/** The original NexusHub order. */
const NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutGrid },
  { label: "Files", href: "/files", icon: FolderOpen },
  { label: "Co-Pilot", href: "/copilot", icon: Bot },
  { label: "Projects", href: "/projects", icon: FolderGit2 },
  { label: "Tasks", href: "/tasks", icon: CheckSquare },
  { label: "Automation", href: "/agents", icon: Workflow },
  { label: "Profile", href: "/profile", icon: User },
  { label: "Design System", href: "/design", icon: Cpu },
];

/** "G then key" jump for each destination, shown in the expanded rail */
const GO_KEY: Record<string, string> = Object.fromEntries(NAV_TARGETS.map((n) => [n.href, n.go.toUpperCase()]));

/** The four destinations that earn a slot in the phone tab bar */
const TAB_ITEMS = ["/dashboard", "/files", "/projects", "/tasks"].map((h) => NAV.find((i) => i.href === h)!);

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/* -------------------------------------------------------------------------- */

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuthStore();
  const [moreOpen, setMoreOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const reduce = useReducedMotion();
  const openCommand = useUIStore((s) => s.openCommand);
  // Runs live in localStorage, so badges wait for hydration to avoid a mismatch.
  const isClient = useIsClient();
  const liveCount = useAgentStore(
    (s) => s.runs.filter((r) => r.status === "running" || r.status === "applying" || r.status === "awaiting-approval").length,
  );
  const agentBadge = isClient ? liveCount : 0;

  // Close the phone sheet and the rail whenever the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMoreOpen(false);
    setExpanded(false);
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

  useSpotlight();
  useAgentBuild(pathname);
  useGoKeys(router.push);
  const isGuest = Boolean(user?.is_anonymous);
  const displayName =
    (user?.user_metadata?.name as string | undefined) || (isGuest ? "Guest" : user?.email?.split("@")[0]) || "Developer";

  return (
    <div className="relative min-h-dvh bg-background text-foreground">
      <a
        href="#main"
        className="btn btn-primary fixed left-3 top-3 z-[400] -translate-y-24 focus-visible:translate-y-0"
      >
        Skip to content
      </a>

      {/* Ambient ground: a red key light, a faint dot grid fading out, grain on body */}
      <div className="ambient" aria-hidden />

      {/* ------------------------------------------------------------------ */}
      {/* Desktop: the floating "neural link" rail. Expands over the page on */}
      {/* hover or keyboard focus; never pushes content around.             */}
      {/* ------------------------------------------------------------------ */}
      <motion.aside
        aria-label="Primary"
        className="fixed bottom-4 left-4 top-4 z-40 hidden flex-col overflow-hidden rounded-2xl border border-white/10 bg-black/60 shadow-2xl backdrop-blur-xl md:flex"
        initial={false}
        animate={{ width: expanded ? 248 : 80 }}
        transition={reduce ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.35 }}
        onPointerEnter={(e) => e.pointerType === "mouse" && setExpanded(true)}
        onPointerLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setExpanded(false);
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-10"
          style={{
            backgroundImage: "radial-gradient(circle at 2px 2px, rgba(255,255,255,0.15) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
          aria-hidden
        />
        <span className="rail-scan pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal/60 to-transparent" aria-hidden />

        <Link
          href="/dashboard"
          aria-label="NexusHub home"
          className="relative flex h-20 shrink-0 items-center gap-3 border-b border-white/5 px-5"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-signal/20 bg-signal/10">
            <TerminalIcon className="h-5 w-5 text-signal" />
          </span>
          <span className={`min-w-0 transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
            <span className="block whitespace-nowrap font-mono text-sm font-bold leading-none tracking-[0.2em] text-ink">
              NEXUS<span className="text-signal">HUB</span>
            </span>
            <span className="mt-1 block font-mono text-[9px] leading-none tracking-widest text-ink-3">SYSTEM.V2</span>
          </span>
        </Link>

        <nav className="no-scrollbar relative flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden p-3">
          <button
            type="button"
            onClick={() => openCommand()}
            className="group relative flex h-12 w-full items-center rounded-xl border border-transparent text-ink-3 transition-colors hover:bg-white/5 hover:text-ink"
            aria-label="Search or run a command (⌘K)"
          >
            <span className="flex w-14 shrink-0 justify-center">
              <Search className="h-5 w-5 transition-colors group-hover:text-signal" />
            </span>
            <span className={`flex flex-1 items-center justify-between pr-3 transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
              <span className="whitespace-nowrap text-sm">Search</span>
              <span className="kbd">⌘K</span>
            </span>
          </button>
          <div className="mx-3 h-px bg-white/5" aria-hidden />
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                className={`group relative flex h-12 items-center rounded-xl border transition-colors duration-200 active:scale-[0.98] ${
                  active
                    ? "border-signal/30 bg-signal/15 text-ink shadow-[0_0_20px_rgba(220,38,38,0.25)]"
                    : "border-transparent text-ink-3 hover:bg-white/5 hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="rail-active"
                    className="absolute bottom-3 left-0 top-3 w-1 rounded-r-full bg-signal shadow-[0_0_10px_#DC2626]"
                    transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                  />
                )}
                <span className="relative flex w-14 shrink-0 justify-center">
                  <item.icon
                    className={`h-5 w-5 transition-colors ${
                      active ? "text-signal drop-shadow-[0_0_5px_rgba(220,38,38,0.8)]" : "group-hover:text-signal"
                    }`}
                  />
                  {item.href === "/agents" && agentBadge > 0 && (
                    <span className="absolute right-3 top-[-2px] h-2 w-2 rounded-full bg-signal ring-2 ring-black" />
                  )}
                </span>
                <span
                  className={`flex flex-1 items-center justify-between pr-3 whitespace-nowrap text-sm font-medium transition-[opacity,transform] duration-200 ${
                    expanded ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-0"
                  }`}
                >
                  {item.label}
                  {GO_KEY[item.href] && (
                    <span className="flex gap-0.5 opacity-60" aria-hidden>
                      <span className="kbd">G</span>
                      <span className="kbd">{GO_KEY[item.href]}</span>
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="relative border-t border-white/5 bg-black/20 p-3">
          <div className="flex h-11 items-center">
            <span className="flex w-14 shrink-0 justify-center">
              <span className="h-2 w-2 rounded-full bg-success shadow-[0_0_10px_var(--success)]" aria-hidden />
            </span>
            <span className={`min-w-0 transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
              <span className="block truncate text-xs font-medium text-ink">{displayName}</span>
              <span className="block font-mono text-[9px] uppercase tracking-wider text-ink-3">
                {isGuest ? "Guest session" : "Online"}
              </span>
            </span>
          </div>
          <ThemeToggle expanded={expanded} />
          <button
            type="button"
            onClick={handleLogout}
            className="group flex h-11 w-full items-center rounded-xl text-ink-3 transition-colors hover:bg-white/5 hover:text-signal"
            aria-label="Sign out"
          >
            <span className="flex w-14 shrink-0 justify-center">
              <LogOut className="h-4 w-4" />
            </span>
            <span className={`whitespace-nowrap text-xs font-medium transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
              Disconnect
            </span>
          </button>
        </div>
      </motion.aside>

      {/* ------------------------------------------------------------------ */}
      {/* Main column                                                        */}
      {/* ------------------------------------------------------------------ */}
      <div className="relative flex min-h-dvh flex-col md:pl-28">
        {/* Phone top bar */}
        <header className="material-bar sticky top-0 z-30 flex h-[var(--topbar-h)] items-center gap-2 border-b border-line px-4 pt-[env(safe-area-inset-top)] md:hidden">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5" aria-label="NexusHub home">
            <span className="grid h-8 w-8 place-items-center rounded-lg border border-signal/20 bg-signal/10">
              <TerminalIcon className="h-4 w-4 text-signal" />
            </span>
            <span className="truncate font-mono text-xs font-bold tracking-[0.2em] text-ink">
              NEXUS<span className="text-signal">HUB</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center">
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => openCommand()} aria-label="Search or run a command">
              <Search />
            </button>
          </div>
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="flex-1 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+24px)] pt-6 outline-none md:pb-10 md:pt-8"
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
                      className="absolute top-0 h-[2px] w-8 rounded-full bg-signal shadow-[0_0_10px_#DC2626]"
                      transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                    />
                  )}
                  <item.icon className={`h-5 w-5 ${active ? "text-signal" : ""}`} strokeWidth={active ? 2 : 1.75} />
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
              className={`relative flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] font-medium active:scale-95 ${
                moreOpen ? "text-ink" : "text-ink-3"
              }`}
            >
              <span className="relative">
                <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} />
                {agentBadge > 0 && (
                  <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-signal ring-2 ring-surface-0" />
                )}
              </span>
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

      <CommandBar />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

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

function ThemeToggle({ expanded }: { expanded: boolean }) {
  const { resolvedTheme, setTheme } = useThemeStore();
  const next = resolvedTheme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      className="group flex h-11 w-full items-center rounded-xl text-ink-3 transition-colors hover:bg-white/5 hover:text-ink"
      aria-label={`Switch to ${next} mode`}
    >
      <span className="flex w-14 shrink-0 justify-center">{resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</span>
      <span className={`whitespace-nowrap text-xs font-medium transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
        {resolvedTheme === "dark" ? "Light mode" : "Dark mode"}
      </span>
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
        className="scrim absolute inset-0"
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
        className="material absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[18px] pb-[calc(var(--safe-bottom)+16px)]"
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
          <Command className="h-4 w-4" /> Search or run a command…
        </button>

        <ul className="grid grid-cols-2 gap-2 px-5 pb-4">
          {NAV.map((item, i) => {
            const active = isActive(pathname, item.href);
            return (
              <motion.li
                key={item.href}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06 + i * 0.025, duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
              >
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-14 items-center gap-3 rounded-xl border px-3.5 text-sm transition-transform active:scale-[0.98] ${
                    active ? "border-signal/40 bg-signal-soft text-ink" : "border-line bg-surface-2 text-ink-2"
                  }`}
                >
                  <item.icon className={`h-[18px] w-[18px] ${active ? "text-signal" : ""}`} strokeWidth={1.75} />
                  {item.label}
                </Link>
              </motion.li>
            );
          })}
        </ul>

        <div className="flex gap-2 px-5 pt-2">
          <ThemeToggleWide />
        </div>
        <div className="px-5 pt-3">
          <button type="button" onClick={onLogout} className="btn btn-danger btn-lg w-full">
            <LogOut /> Sign out
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function ThemeToggleWide() {
  const { resolvedTheme, setTheme } = useThemeStore();
  const next = resolvedTheme === "dark" ? "light" : "dark";
  return (
    <button type="button" onClick={() => setTheme(next)} className="btn btn-secondary btn-lg w-full">
      {resolvedTheme === "dark" ? <Sun /> : <Moon />}
      {resolvedTheme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}
