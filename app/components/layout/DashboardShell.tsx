"use client";

/**
 * DASHBOARD SHELL: the frame around every signed-in screen.
 *
 *  ≥768px  the rail is a card-edge connector. Each destination has a copper
 *          contact that plugs into the edge of the screen; a live trace runs
 *          from the current one to the page title. Hover or keyboard focus
 *          opens the rail over the page to show what's behind each contact.
 *  <768px  the same connector turned on its side: a tab bar at the bottom,
 *          and a "More" sheet with every destination
 *
 * The shell lives in app/(workspace)/layout.tsx, so it does not re-mount (or
 * re-animate) when moving between screens.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { useUIStore } from "@/lib/store/ui-store";
import { useAutomations, useLiveWorkspace } from "@/lib/automation/hooks";
import { formatSize, useWorkspace } from "@/lib/board/useWorkspace";
import { useSpotlight } from "@/hooks/useSpotlight";
import { useAgentBuild } from "../effects/AgentBuild";
import { useGoKeys } from "@/hooks/useGoKeys";
import { NAV_TARGETS } from "@/lib/agent/command";
import { createClient } from "@/lib/supabase/client";
import CommandBar from "../agent/CommandBar";
import { InboxButton } from "../automation/Inbox";
import BoardField from "../board/BoardField";
import TitleTrace from "../board/TitleTrace";
import { EASE_DRAWER, useFocusTrap } from "../ui/kit";
import { MaskSwitch } from "../ui/MaskSwitch";
import { Logo, Mark, TraceText } from "../ui/TraceText";
import {
  AutomationIcon,
  CoPilotIcon,
  DashboardIcon,
  DesignIcon,
  FilesIcon,
  MoreIcon,
  ProfileIcon,
  ProjectsIcon,
  SearchIcon,
  SignOutIcon,
  TasksIcon,
  type BoardIcon,
} from "../ui/icons";

interface NavItem {
  label: string;
  /** Shorter name where the full one won't fit */
  short?: string;
  href: string;
  icon: BoardIcon;
}

/** The original NexusHub order. */
const NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: DashboardIcon },
  { label: "Files", href: "/files", icon: FilesIcon },
  { label: "Co-Pilot", href: "/copilot", icon: CoPilotIcon },
  { label: "Projects", href: "/projects", icon: ProjectsIcon },
  { label: "Tasks", href: "/tasks", icon: TasksIcon },
  { label: "Automation", href: "/agents", icon: AutomationIcon },
  { label: "Profile", href: "/profile", icon: ProfileIcon },
  { label: "Design System", short: "Design", href: "/design", icon: DesignIcon },
];

/** "G then key" jump for each destination, shown in the open rail */
const GO_KEY: Record<string, string> = Object.fromEntries(NAV_TARGETS.map((n) => [n.href, n.go.toUpperCase()]));

/** The four destinations that earn a slot in the phone tab bar */
const TAB_ITEMS = ["/dashboard", "/files", "/projects", "/tasks"].map((h) => NAV.find((i) => i.href === h)!);

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/* -------------------------------------------------------------------------- */

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [moreOpen, setMoreOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const openCommand = useUIStore((s) => s.openCommand);

  // Close the phone sheet and the rail whenever the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMoreOpen(false);
    setOpen(false);
  }

  const signOut = async () => {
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
  useLiveWorkspace();
  const name =
    (user?.user_metadata?.name as string | undefined) ||
    (user?.is_anonymous ? "Guest" : user?.email?.split("@")[0]) ||
    "Developer";

  return (
    <div className="relative min-h-dvh text-ink">
      <a href="#main" className="btn btn-primary fixed left-3 top-3 z-[400] -translate-y-24 focus-visible:translate-y-0">
        Skip to content
      </a>

      <BoardField />
      <TitleTrace />
      <Rail pathname={pathname} name={name} open={open} setOpen={setOpen} onSignOut={signOut} />

      <div className="relative flex min-h-dvh flex-col md:pl-[calc(var(--rail-inset)+var(--rail-w)+12px)]">
        {/* Phone top bar */}
        <header className="sticky top-0 z-30 flex h-[calc(var(--topbar-h)+env(safe-area-inset-top))] items-center border-b border-line bg-surface-0 pl-4 pr-1.5 pt-[env(safe-area-inset-top)] md:hidden">
          <Link href="/dashboard" aria-label="NexusHub home" className="flex h-11 items-center">
            <Logo size={30} />
          </Link>
          <InboxButton className="ml-auto grid h-11 w-11 place-items-center text-ink" />
          <button type="button" className="grid h-11 w-11 place-items-center text-ink" onClick={() => openCommand()} aria-label="Search or run a command">
            <SearchIcon width={22} height={22} />
          </button>
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="flex-1 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+28px)] pt-6 outline-none md:pb-14 md:pt-9"
        >
          {children}
        </main>
      </div>

      <TabBar pathname={pathname} moreOpen={moreOpen} onMore={() => setMoreOpen(true)} />
      <AnimatePresence>
        {moreOpen && <MoreSheet pathname={pathname} name={name} onClose={() => setMoreOpen(false)} onSignOut={signOut} />}
      </AnimatePresence>
      <CommandBar />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Desktop rail                                                               */
/* -------------------------------------------------------------------------- */

function Rail({
  pathname,
  name,
  open,
  setOpen,
  onSignOut,
}: {
  pathname: string;
  name: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  onSignOut: () => void;
}) {
  const reduce = useReducedMotion();
  const openCommand = useUIStore((s) => s.openCommand);
  const details = useNavDetails(open);
  const facts = `whitespace-nowrap transition-opacity duration-150 ${open ? "opacity-100" : "opacity-0"}`;

  return (
    <motion.aside
      data-rail
      aria-label="Primary"
      className="fixed bottom-4 left-0 top-4 z-40 hidden md:block"
      initial={false}
      animate={{ width: open ? 274 : 110 }}
      transition={reduce ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.32 }}
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      {/* The board itself starts where the contacts leave the screen edge */}
      <div
        className={`absolute inset-y-0 left-[var(--rail-inset)] right-0 border border-line-strong bg-surface-1 [--cut:12px] cut-2 transition-shadow duration-200 ${
          open ? "shadow-[var(--elevation-3)]" : ""
        }`}
        aria-hidden
      />

      <div className="relative flex h-full flex-col overflow-hidden">
        <Link href="/dashboard" aria-label="NexusHub home" className="flex h-[72px] shrink-0 items-center pl-[var(--rail-inset)]">
          <span className="grid w-[88px] shrink-0 place-items-center">
            <Mark size={36} />
          </span>
          <TraceText weight={84} signalFrom={5} className={`text-[19px] leading-none text-ink ${facts}`}>
            NEXUSHUB
          </TraceText>
        </Link>

        <nav className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden pb-2">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <div key={item.href}>
                {/* The key notch: connectors have one so a card can't go in backwards */}
                {item.href === "/profile" && (
                  <div className="relative my-1.5 h-2" aria-hidden>
                    <span className="absolute left-[var(--rail-inset)] top-0 h-2 w-4 border-y border-r border-line-strong bg-surface-0" />
                  </div>
                )}
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.label}
                  data-rail-active={active || undefined}
                  className="group relative flex h-[58px] w-full items-center -outline-offset-4 [@media(max-height:820px)]:h-[52px]"
                >
                  {active && (
                    <motion.span
                      layoutId="rail-active"
                      className="absolute inset-y-[3px] left-[var(--rail-inset)] right-0 bg-signal-fill"
                      transition={{ type: "spring", bounce: 0, duration: 0.32 }}
                    />
                  )}
                  <span
                    className={`absolute left-0 h-[22px] rounded-r-[1px] transition-[width] duration-200 ${
                      active ? "w-[34px] [background:var(--metal)]" : "w-[29px] [background:var(--metal-rest)] group-hover:w-[33px] group-hover:[background:var(--metal)]"
                    }`}
                    aria-hidden
                  />
                  <span
                    className={`relative ml-[36px] grid w-[74px] shrink-0 justify-items-center gap-1 text-[12.5px] font-medium leading-none transition-colors ${
                      active ? "text-signal-ink" : "text-ink-2 group-hover:text-ink"
                    }`}
                  >
                    <item.icon width={23} height={23} />
                    {item.short ?? item.label}
                  </span>
                  <span
                    className={`relative flex min-w-0 flex-1 items-center justify-between gap-2 pl-2 pr-3 text-[14.5px] ${facts} ${active ? "text-signal-ink" : "text-ink-2"}`}
                    aria-hidden
                  >
                    <span className="truncate">{details[item.href]}</span>
                    <span className={`font-mono text-[12.5px] ${active ? "" : "text-ink-3"}`}>G {GO_KEY[item.href]}</span>
                  </span>
                </Link>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 pb-2.5 pl-[var(--rail-inset)]">
          <InboxButton className="group flex h-11 w-full items-center text-ink-2 -outline-offset-4 hover:text-ink" iconClassName="grid w-[88px] shrink-0 place-items-center">
            <span className={`text-[14.5px] ${facts}`}>Inbox</span>
          </InboxButton>
          <button type="button" onClick={() => openCommand()} className="group flex h-11 w-full items-center text-ink-2 -outline-offset-4 hover:text-ink" aria-label="Search or run a command (⌘K)">
            <span className="grid w-[88px] shrink-0 place-items-center">
              <SearchIcon width={21} height={21} />
            </span>
            <span className={`flex flex-1 items-center justify-between pr-3 text-[14.5px] ${facts}`}>
              Search <span className="font-mono text-[12.5px] text-ink-3">⌘K</span>
            </span>
          </button>
          <div className="flex h-11 items-center">
            <div className="grid w-[88px] shrink-0 place-items-center">
              <MaskSwitch />
            </div>
            <span className={`text-[14.5px] text-ink-2 ${facts}`}>Board colour</span>
          </div>
          <button type="button" onClick={onSignOut} className="group flex h-11 w-full items-center text-ink-2 -outline-offset-4 hover:text-ink" aria-label="Sign out">
            <span className="grid w-[88px] shrink-0 place-items-center">
              <SignOutIcon width={21} height={21} />
            </span>
            <span className={`min-w-0 truncate pr-3 text-[14.5px] ${facts}`}>Sign out {name}</span>
          </button>
        </div>
      </div>
    </motion.aside>
  );
}

/** What each contact carries right now. Fetched the first time the rail opens. */
function useNavDetails(open: boolean): Record<string, string> {
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  const { open: tasks, overdue, activeProjects, storage, loading, storageLoading } = useWorkspace(opened);
  const { automations, waiting, loading: automationsLoading } = useAutomations(opened);
  const switchedOn = automations.filter((a) => a.is_active).length;
  return {
    "/dashboard": "Every screen",
    "/files": storageLoading ? "" : `${formatSize(storage)} used`,
    "/copilot": "Ask a question",
    "/projects": loading ? "" : `${activeProjects.length} active`,
    "/tasks": loading ? "" : overdue.length ? `${overdue.length} overdue` : `${tasks.length} open`,
    "/agents": automationsLoading ? "" : waiting.length ? `${waiting.length} to approve` : switchedOn ? `${switchedOn} on` : "None yet",
    "/profile": "Your card",
    "/design": "Components",
  };
}

/* -------------------------------------------------------------------------- */
/* Phone tab bar                                                              */
/* -------------------------------------------------------------------------- */

function TabBar({ pathname, moreOpen, onMore }: { pathname: string; moreOpen: boolean; onMore: () => void }) {
  const elsewhere = !TAB_ITEMS.some((i) => isActive(pathname, i.href));
  const slot = "relative flex h-[var(--tabbar-h)] w-full flex-col items-center gap-1 pt-2.5 text-[12.5px] max-[359px]:text-[11.5px] font-semibold leading-none transition-transform active:scale-95";
  /** The contact runs off the bottom of the screen, under the home indicator */
  const contact = (on: boolean) => (
    <span className={`absolute -bottom-10 top-[54px] w-9 rounded-t-[1px] ${on ? "[background:var(--metal)]" : "[background:var(--metal-rest)]"}`} aria-hidden />
  );
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 overflow-hidden border-t border-line-strong bg-surface-1 pb-[var(--safe-bottom)] md:hidden">
      <ul className="grid grid-cols-5">
        {TAB_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={active ? "page" : undefined} className={`${slot} ${active ? "text-ink" : "text-ink-2"}`}>
                <item.icon width={23} height={23} className={active ? "text-signal" : ""} />
                {item.label}
                {contact(active)}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onMore} aria-expanded={moreOpen} aria-controls="more-sheet" className={`${slot} ${moreOpen || elsewhere ? "text-ink" : "text-ink-2"}`}>
            <MoreIcon width={23} height={23} className={elsewhere ? "text-signal" : ""} />
            More
            {contact(moreOpen || elsewhere)}
          </button>
        </li>
      </ul>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* Phone "More" sheet: every destination and the account                      */
/* -------------------------------------------------------------------------- */

function MoreSheet({
  pathname,
  name,
  onClose,
  onSignOut,
}: {
  pathname: string;
  name: string;
  onClose: () => void;
  onSignOut: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onClose);

  return (
    <div className="fixed inset-0 z-[150] md:hidden">
      <motion.div className="scrim absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div
        ref={ref}
        id="more-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="All destinations"
        className="material absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto px-5 pb-[calc(var(--safe-bottom)+16px)] [--cut:12px] cut"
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
        <div className="flex items-center justify-between pb-3">
          <span className="head truncate text-[19px] text-ink">{name}</span>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon -mr-2" aria-label="Close menu">
            <X />
          </button>
        </div>

        <ul className="grid grid-cols-2 gap-x-5 border-t border-line">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="border-b border-line">
                <Link href={item.href} aria-current={active ? "page" : undefined} className={`flex h-[54px] items-center gap-3 font-semibold ${active ? "text-ink" : "text-ink-2"}`}>
                  <item.icon width={22} height={22} className={active ? "text-signal" : ""} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="field-label mt-5">Board colour</p>
        <MaskSwitch labels />
        <button type="button" onClick={onSignOut} className="btn btn-secondary mt-5 w-full">
          Sign out
        </button>
      </motion.div>
    </div>
  );
}
