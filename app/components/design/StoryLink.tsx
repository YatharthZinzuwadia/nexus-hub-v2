"use client";

import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { storyHref } from "@/lib/design/library";

/** Show a story without a trip to the server: Next keeps useSearchParams in step with pushState. */
export const openStory = (id: string | null) => window.history.pushState(null, "", id ? storyHref(id) : "/design");

/** A real link (new tab, copy address) that switches in place on a plain click. */
export default function StoryLink({
  storyId,
  onOpen,
  ...rest
}: { storyId: string | null; onOpen?: () => void } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const onClick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    openStory(storyId);
    onOpen?.();
  };
  return <a href={storyId ? storyHref(storyId) : "/design"} onClick={onClick} {...rest} />;
}
