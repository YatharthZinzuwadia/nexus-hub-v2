"use client";

/**
 * COMMAND BAR (⌘K / Ctrl+K / "/")
 * One input that understands three things: run an agent, create a task in
 * plain words, or jump somewhere. Opens instantly with no animation (it's a
 * keyboard-first surface used many times a day).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CornerDownLeft,
  Palette,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useUIStore } from "@/lib/store/ui-store";
import { useAuthStore } from "@/lib/store/auth-store";
import { MASKS, useThemeStore } from "@/lib/store/theme-store";
import { NAV_TARGETS, parseCommand, type Intent } from "@/lib/agent/command";
import { AGENTS, getAgent } from "@/lib/automation/agents";
import { triggerInfo } from "@/lib/automation/catalog";
import { useAutomations } from "@/lib/automation/hooks";
import { createTask } from "@/lib/api/tasks";
import { SearchIcon } from "../ui/icons";
import { useFocusTrap } from "../ui/kit";

interface Row {
  id: string;
  group: string;
  icon: LucideIcon;
  label: string;
  hint?: string;
  /** Keyboard shortcut shown on the right, e.g. ["G", "D"] */
  keys?: string[];
  intent: Intent;
}

export default function CommandBar() {
  const open = useUIStore((s) => s.commandOpen);
  const seed = useUIStore((s) => s.commandSeed);
  const openCommand = useUIStore((s) => s.openCommand);
  const close = useUIStore((s) => s.closeCommand);

  // Global shortcuts: ⌘K / Ctrl+K anywhere, "/" when not typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable=true]");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (useUIStore.getState().commandOpen) close();
        else openCommand();
      } else if (e.key === "/" && !typing && !useUIStore.getState().commandOpen) {
        e.preventDefault();
        openCommand();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openCommand, close]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(<CommandPanel seed={seed} onClose={close} />, document.body);
}

function CommandPanel({ seed, onClose }: { seed: string; onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setTheme = useThemeStore((s) => s.setTheme);
  const { automations } = useAutomations();
  const [query, setQuery] = useState(seed);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, true, onClose);

  const rows = useMemo<Row[]>(() => {
    if (!query.trim()) {
      return [
        ...AGENTS.map((w) => ({
          id: `run-${w.id}`,
          group: "Run an agent",
          icon: w.icon,
          label: w.name,
          hint: w.writes ? "Suggests changes" : "Only reads",
          intent: { kind: "run", agent: w.id, label: w.name } as Intent,
        })),
        ...NAV_TARGETS.map((n) => ({
          id: `nav-${n.href}`,
          group: "Jump to",
          icon: ArrowRight,
          label: n.label,
          keys: ["G", n.go.toUpperCase()],
          intent: { kind: "navigate", href: n.href, label: n.label } as Intent,
        })),
      ];
    }
    const parsed: Row[] = parseCommand(query).map((intent, i) => {
      switch (intent.kind) {
        case "create-task": {
          const d = intent.draft;
          const meta = [d.priority !== "medium" && d.priority, ...d.tags.map((t) => `#${t}`), d.due_date && `due ${d.due_date}`]
            .filter(Boolean)
            .join(", ");
          return { id: `c${i}`, group: "Create", icon: Plus, label: `New task: ${d.title}`, hint: meta, intent };
        }
        case "run": {
          const agent = getAgent(intent.agent)!;
          return { id: `r${i}`, group: "Run an agent", icon: agent.icon, label: agent.name, hint: agent.blurb, intent };
        }
        case "new-automation":
          return { id: `a${i}`, group: "Create", icon: Plus, label: "New automation", intent };
        case "theme":
          return {
            id: `t${i}`,
            group: "Appearance",
            icon: Palette,
            label: `Paint the board ${MASKS.find((m) => m.id === intent.theme)?.label.toLowerCase() ?? "to match my system"}`,
            intent,
          };
        case "navigate":
          return { id: `n${i}`, group: "Jump to", icon: ArrowRight, label: intent.label, intent };
      }
    });
    // Never dead-end: a bare "go"/"open" lists every screen, and any screen
    // whose name starts with what was typed is offered as a jump too
    const q = query.trim().toLowerCase();
    const verbOnly = /^(go|open|jump|goto)( to)?$/.test(q);
    const shown = new Set(parsed.map((r) => (r.intent.kind === "navigate" ? r.intent.href : "")));
    const jumps: Row[] = NAV_TARGETS.filter(
      (n) =>
        !shown.has(n.href) &&
        (verbOnly || n.label.toLowerCase().startsWith(q) || n.keywords.some((k) => k.startsWith(q))),
    ).map((n) => ({
      id: `nav-${n.href}`,
      group: "Jump to",
      icon: ArrowRight,
      label: n.label,
      keys: ["G", n.go.toUpperCase()],
      intent: { kind: "navigate", href: n.href, label: n.label } as Intent,
    }));
    // Your own automations, by name: "run flag late work" or just "flag"
    const wanted = q.replace(/^run\s+/, "");
    const mine: Row[] = automations
      .filter((a) => wanted.length > 1 && a.name.toLowerCase().includes(wanted))
      .slice(0, 4)
      .map((a) => ({
        id: `auto-${a.id}`,
        group: "Run an automation",
        icon: triggerInfo(a.trigger_type).icon,
        label: a.name,
        intent: { kind: "navigate", href: `/agents?start=${a.id}`, label: a.name },
      }));
    return [...mine, ...parsed, ...jumps];
  }, [query, automations]);

  useEffect(() => setActive(0), [query]);

  // Keep the highlighted row in view while arrowing through a long list
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const execute = useCallback(
    async (row: Row | undefined) => {
      if (!row || busy) return;
      const intent = row.intent;
      if (intent.kind === "navigate") {
        onClose();
        router.push(intent.href);
      } else if (intent.kind === "theme") {
        setTheme(intent.theme);
        onClose();
      } else if (intent.kind === "run") {
        if (!user) return toast.error("Sign in to run agents.");
        onClose();
        router.push(`/agents?start=${intent.agent}`);
      } else if (intent.kind === "new-automation") {
        onClose();
        router.push("/agents?edit=new");
      } else if (intent.kind === "create-task") {
        if (!user) return toast.error("Sign in to create tasks.");
        if (!intent.draft.title) return;
        setBusy(true);
        try {
          await createTask({ user_id: user.id, status: "todo", ...intent.draft });
          queryClient.invalidateQueries({ queryKey: ["tasks", user.id] });
          toast.success(`Task created: ${intent.draft.title}`, {
            action: { label: "Open board", onClick: () => router.push("/tasks") },
          });
          onClose();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Couldn't create the task.");
        } finally {
          setBusy(false);
        }
      }
    },
    [busy, onClose, queryClient, router, setTheme, user],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(rows.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      void execute(rows[active]);
    }
  };

  let lastGroup = "";

  return (
    <div className="fixed inset-0 z-[300] flex items-start justify-center sm:px-4 sm:pt-[12dvh]">
      <div className="scrim absolute inset-0" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command bar"
        className="material relative flex h-[100dvh] w-full flex-col overflow-hidden sm:h-auto sm:max-h-[min(560px,76dvh)] sm:max-w-[640px] sm:cut sm:border"
      >
        <div className="flex items-center gap-3 border-b border-line px-4 pt-[max(0px,env(safe-area-inset-top))] sm:pt-0">
          <SearchIcon width={21} height={21} className="shrink-0 text-ink-3" />
          <input
            data-autofocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Go somewhere, add a task, run an agent"
            className="h-16 min-w-0 flex-1 bg-transparent text-[18px] text-ink outline-none placeholder:text-ink-3"
            aria-label="Command"
            aria-controls="command-list"
            aria-activedescendant={rows[active] ? `cmd-${rows[active].id}` : undefined}
            role="combobox"
            aria-expanded
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm sm:hidden">
            Close
          </button>
          <span className="kbd hidden sm:inline-flex">esc</span>
        </div>

        <div ref={listRef} id="command-list" role="listbox" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {rows.length === 0 && (
            <p className="px-3 py-8 text-center text-ink-2">Nothing matches. Try “what’s overdue” or “new task …”.</p>
          )}
          {rows.map((row, i) => {
            const header = row.group !== lastGroup ? row.group : null;
            lastGroup = row.group;
            const Icon = row.icon;
            return (
              <div key={row.id}>
                {header && <div className="px-3 pb-1.5 pt-4 text-[15px] font-semibold text-ink-2">{header}</div>}
                <button
                  type="button"
                  id={`cmd-${row.id}`}
                  role="option"
                  aria-selected={i === active}
                  data-index={i}
                  onMouseMove={() => setActive(i)}
                  onClick={() => void execute(row)}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-left ${
                    i === active ? "bg-surface-3" : ""
                  }`}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${i === active ? "text-gold" : "text-ink-3"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink">{row.label}</span>
                    {row.hint && <span className="block truncate text-[15px] text-ink-2">{row.hint}</span>}
                  </span>
                  {row.keys && (
                    <span className="hidden shrink-0 items-center gap-1 sm:flex" aria-label={`Shortcut ${row.keys.join(" then ")}`}>
                      {row.keys.map((k) => (
                        <span key={k} className="kbd">
                          {k}
                        </span>
                      ))}
                    </span>
                  )}
                  {i === active && !row.keys && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden />}
                </button>
              </div>
            );
          })}
        </div>

        <div className="hidden items-center gap-4 border-t border-line px-4 py-3 text-[15px] text-ink-2 sm:flex">
          <span className="flex items-center gap-1.5">
            <span className="kbd">↑</span>
            <span className="kbd">↓</span> move
          </span>
          <span className="flex items-center gap-1.5">
            <span className="kbd">↵</span> run
          </span>
          <span className="ml-auto truncate">Try “new task Ship demo !high due fri”</span>
        </div>
      </div>
    </div>
  );
}
