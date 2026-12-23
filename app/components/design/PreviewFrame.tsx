"use client";

/**
 * PREVIEW FRAME: renders one story, alone.
 * Inside the /design canvas it takes orders by message; opened directly it
 * reads the story from the address and stands on its own.
 */

import { Component, useCallback, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useIsClient } from "@/hooks/useMediaQuery";
import { useSpotlight } from "@/hooks/useSpotlight";
import { resolveArgs, type Args } from "@/lib/design/csf";
import { findStory } from "@/lib/design/library";
import { isLibraryMessage, type FrameMessage, type PreviewTheme } from "@/lib/design/messages";

const LAYOUT = {
  // The bounded track lets max-w-full on a story shrink it on phones
  centered: "grid min-h-dvh grid-cols-[minmax(0,1fr)] place-items-center p-6",
  padded: "min-h-dvh p-5 sm:p-8",
  fullscreen: "min-h-dvh",
};

const tell = (message: FrameMessage) => {
  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
};

/** Short, safe text for whatever a callback was given. */
const describe = (values: unknown[]) =>
  values
    .map((v) => {
      if (typeof v === "string") return v;
      try {
        return JSON.stringify(v) ?? "";
      } catch {
        return "";
      }
    })
    .filter(Boolean)
    .join(", ")
    .slice(0, 160);

export default function PreviewFrame({ storyId, theme }: { storyId: string; theme?: PreviewTheme }) {
  // Stories read the window and the clock, so they only render in the browser
  const isClient = useIsClient();
  const [shown, setShown] = useState<{ storyId: string; args: Args; run: number }>({ storyId, args: {}, run: 0 });
  useSpotlight();

  useEffect(() => {
    // A frame of its own means a theme of its own: set on <html> here, never saved
    const root = document.documentElement;
    // The site reserves room for a scrollbar; in a small canvas that only looks off-centre
    root.style.scrollbarGutter = "auto";
    const applyTheme = (t: PreviewTheme) => root.setAttribute("data-theme", t);
    // The app's ThemeProvider sets the saved theme in its first effects, after this one
    const first = window.setTimeout(() => theme && applyTheme(theme), 0);

    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || !isLibraryMessage(e) || e.data.kind !== "nexus:render") return;
      window.clearTimeout(first);
      applyTheme(e.data.theme);
      setShown({ storyId: e.data.storyId, args: e.data.args, run: e.data.run });
    };
    window.addEventListener("message", onMessage);
    tell({ kind: "nexus:ready" });
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("message", onMessage);
    };
  }, [theme]);

  // A toast from the last story has no business on the next one
  useEffect(() => () => void toast.dismiss(), [shown.storyId]);

  const onEvent = useCallback(
    (name: string, values: unknown[]) => tell({ kind: "nexus:event", name, detail: describe(values) }),
    [],
  );

  // Links inside a story would load the app into the canvas; report them instead
  const holdLinks = (e: MouseEvent) => {
    const link = (e.target as Element).closest?.("a[href]");
    if (!link || window.parent === window) return;
    e.preventDefault();
    onEvent("open", [link.getAttribute("href")]);
  };

  const found = findStory(shown.storyId);
  const args = useMemo(
    () => (found ? resolveArgs(found.story, { ...found.story.args, ...shown.args }, onEvent) : {}),
    [found, shown.args, onEvent],
  );

  if (!isClient) return null;
  if (!found)
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center text-[15px] text-ink-2">
        There&apos;s no story with this address. Pick one from the design system.
      </main>
    );

  return (
    <main className={LAYOUT[found.story.parameters.layout ?? "padded"]} onClickCapture={holdLinks}>
      <StoryBoundary key={`${shown.storyId}:${shown.run}`}>
        <StoryView render={found.story.render} args={args} />
      </StoryBoundary>
    </main>
  );
}

/** A component of its own, so a story's render function may use hooks. */
function StoryView({ render, args }: { render: (args: Args) => ReactNode; args: Args }) {
  return render(args);
}

/** A story that throws shows its message instead of blanking the canvas. */
class StoryBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : "Unknown error" };
  }
  render() {
    if (this.state.error === null) return this.props.children;
    return (
      <div className="max-w-md" role="alert">
        <p className="text-[15px] font-medium text-ink">This story stopped working.</p>
        <p className="mt-1 font-mono text-[14.5px] text-signal">{this.state.error}</p>
      </div>
    );
  }
}
