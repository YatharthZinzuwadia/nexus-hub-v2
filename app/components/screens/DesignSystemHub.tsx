"use client";

/**
 * DESIGN SYSTEM — a Storybook-style library of what NexusHub is made of.
 *
 * The overview keeps the tab's eight original sections. Picking one opens the
 * workbench: the live component on a canvas you can resize, controls for its
 * props, and the code for what you see. Everything comes from the story files
 * in /stories, which Storybook reads too (`yarn storybook`).
 */

import { useCallback, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import Canvas from "../design/Canvas";
import Inspector, { type LoggedEvent } from "../design/Inspector";
import LibraryNav from "../design/LibraryNav";
import SectionVisual from "../design/SectionVisual";
import StoryLink, { openStory } from "../design/StoryLink";
import { Dialog, PageHeader } from "../ui/kit";
import type { Args } from "@/lib/design/csf";
import { findStory, LIBRARY } from "@/lib/design/library";

/** Two wide tiles, then two rows of three, on a six-column grid. */
const TILE_SPAN = (i: number) => (i < 2 ? "xl:col-span-3" : "xl:col-span-2");

type Found = NonNullable<ReturnType<typeof findStory>>;

export default function DesignSystemHub() {
  const params = useSearchParams();
  const found = findStory(params.get("story"));
  const [browsing, setBrowsing] = useState(false);

  const nav = {
    activeComponent: found?.component.id ?? null,
    activeSection: found?.section.id ?? null,
  };

  return (
    <div className="page">
      <PageHeader title="DESIGN_SYSTEM" path={found ? `~/design/${found.section.id}` : "~/design"} />

      <div className="lg:grid lg:grid-cols-[224px_minmax(0,1fr)] lg:gap-8">
        <aside className="hidden lg:block">
          <div className="custom-scrollbar sticky top-8 -m-1 max-h-[calc(100dvh-4rem)] overflow-y-auto p-1">
            <LibraryNav {...nav} />
          </div>
        </aside>

        <div className="min-w-0">
          {/* Below 1024px the sidebar becomes one button and a sheet */}
          <button type="button" className="btn btn-secondary mb-5 w-full justify-between lg:hidden" onClick={() => setBrowsing(true)}>
            {found ? `${found.section.title}: ${found.component.name}` : "Browse components"}
            <ChevronDown />
          </button>
          {found ? <Workbench {...found} /> : <Overview />}
        </div>
      </div>

      <Dialog open={browsing} onClose={() => setBrowsing(false)} title="Browse" size="sm">
        <LibraryNav {...nav} onPick={() => setBrowsing(false)} />
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Overview() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
      {LIBRARY.map((s, i) => (
        <li key={s.id} className={TILE_SPAN(i)} data-build>
          <StoryLink
            storyId={s.components[0].stories[0].id}
            onOpen={() => window.scrollTo({ top: 0 })}
            className="group card-link panel spot block h-full overflow-hidden"
          >
            <SectionVisual id={s.id} />
            <div className="p-5">
              <h2 className="text-base font-semibold text-ink">{s.title}</h2>
              <p className="mt-1 text-sm text-ink-2">{s.summary}</p>
            </div>
          </StoryLink>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */

const NO_EDITS: Args = {};
const NO_EVENTS: LoggedEvent[] = [];
const MAX_EVENTS = 30;

function Workbench({ story, component }: Found) {
  // Edits and events belong to one story; showing another starts clean
  const [edits, setEdits] = useState({ storyId: story.id, args: NO_EDITS });
  const [log, setLog] = useState({ storyId: story.id, events: NO_EVENTS });
  const args = edits.storyId === story.id ? edits.args : NO_EDITS;
  const events = log.storyId === story.id ? log.events : NO_EVENTS;
  const nextKey = useRef(0);

  const onEvent = useCallback(
    (name: string, detail: string) => {
      const event = { key: nextKey.current++, name, detail };
      setLog((l) => ({ storyId: story.id, events: [event, ...(l.storyId === story.id ? l.events : [])].slice(0, MAX_EVENTS) }));
    },
    [story.id],
  );

  return (
    <article>
      <header className="mb-5">
        <h2 className="text-xl font-semibold tracking-tight text-ink">{component.name}</h2>
        <p className="mt-1 max-w-[65ch] text-[15px] text-ink-2">{story.description ?? component.description}</p>
        {component.stories.length > 1 && (
          <div className="segmented mt-4" role="group" aria-label="Examples">
            {component.stories.map((s) => (
              <button key={s.id} type="button" aria-pressed={s.id === story.id} onClick={() => openStory(s.id)}>
                {s.name}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_340px] 2xl:items-start">
        <Canvas storyId={story.id} title={`${component.name}, ${story.name}`} args={args} onEvent={onEvent} />
        <Inspector
          story={story}
          args={{ ...story.args, ...args }}
          edited={args !== NO_EDITS}
          onChange={(key, value) => setEdits({ storyId: story.id, args: { ...args, [key]: value } })}
          onReset={() => setEdits({ storyId: story.id, args: NO_EDITS })}
          events={events}
        />
      </div>
    </article>
  );
}
