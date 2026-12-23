"use client";

/**
 * LIBRARY NAV — search plus the eight sections, one open at a time.
 * Up and down move between links, Enter in the search opens the first match.
 */

import { useMemo, useState, type KeyboardEvent } from "react";
import { ChevronRight, Search } from "lucide-react";
import { LIBRARY, type SectionId } from "@/lib/design/library";
import StoryLink, { openStory } from "./StoryLink";

interface LibraryNavProps {
  /** Component on the canvas; null on the overview */
  activeComponent: string | null;
  activeSection: SectionId | null;
  /** After a pick: the phone sheet closes itself with this */
  onPick?: () => void;
}

export default function LibraryNav({ activeComponent, activeSection, onPick }: LibraryNavProps) {
  const [query, setQuery] = useState("");
  const [openSection, setOpenSection] = useState<SectionId | null>(activeSection);

  // Follow the canvas: arriving at a story opens its section
  const [lastSection, setLastSection] = useState(activeSection);
  if (lastSection !== activeSection) {
    setLastSection(activeSection);
    setOpenSection(activeSection);
  }

  const q = query.trim().toLowerCase();
  // A match on the section, the component or one of its stories keeps the component
  const sections = useMemo(
    () =>
      LIBRARY.map((s) => ({
        ...s,
        components: q
          ? s.components.filter((c) => [s.title, c.name, ...c.stories.map((x) => x.name)].join(" ").toLowerCase().includes(q))
          : s.components,
      })).filter((s) => s.components.length > 0),
    [q],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-item]"));
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = items[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus();
  };

  const itemClass = (active: boolean) =>
    `flex min-h-9 items-center rounded-[var(--radius-sm)] px-3 text-[13.5px] transition-colors pointer-coarse:min-h-11 ${
      active ? "bg-signal-soft font-medium text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
    }`;

  return (
    <nav aria-label="Design system" onKeyDown={onKeyDown}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          data-item
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.stopPropagation();
              setQuery("");
            }
            // Enter opens the first match
            const first = sections[0]?.components[0]?.stories[0];
            if (e.key === "Enter" && q && first) {
              openStory(first.id);
              onPick?.();
            }
          }}
          className="field !pl-9 [&::-webkit-search-cancel-button]:hidden"
          placeholder="Find a component"
          aria-label="Find a component"
        />
      </div>

      <ul className="mt-3 space-y-0.5">
        {!q && (
          <li>
            <StoryLink data-item storyId={null} onOpen={onPick} aria-current={activeComponent ? undefined : "page"} className={itemClass(!activeComponent)}>
              Overview
            </StoryLink>
          </li>
        )}
        {sections.map((s) => {
          const open = Boolean(q) || openSection === s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                data-item
                aria-expanded={open}
                onClick={() => setOpenSection(open ? null : s.id)}
                className="flex min-h-9 w-full items-center gap-2 rounded-[var(--radius-sm)] px-3 text-left text-[13.5px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink pointer-coarse:min-h-11"
              >
                <span className="flex-1">{s.title}</span>
                <ChevronRight
                  className={`h-3.5 w-3.5 text-ink-3 transition-transform duration-150 ${open ? "rotate-90" : ""}`}
                  aria-hidden
                />
              </button>
              {open && (
                <ul className="mb-2 ml-3 space-y-0.5 border-l border-line pl-2">
                  {s.components.map((c) => (
                    <li key={c.id}>
                      <StoryLink
                        data-item
                        storyId={c.stories[0].id}
                        onOpen={onPick}
                        aria-current={c.id === activeComponent ? "page" : undefined}
                        className={itemClass(c.id === activeComponent)}
                      >
                        {c.name}
                      </StoryLink>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {sections.length === 0 && <p className="px-3 py-4 text-sm text-ink-2">Nothing called “{query.trim()}”. Try a shorter word.</p>}
    </nav>
  );
}
