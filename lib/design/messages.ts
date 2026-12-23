/**
 * What the /design page and its preview frame say to each other. Both sides
 * are the same origin; `isLibraryMessage` drops everything else (extensions,
 * dev tools) that also uses window messages.
 */

import type { Mask } from "@/lib/store/theme-store";
import type { Args } from "./csf";

export type PreviewTheme = Mask;

/** Page → frame: show this story, like this. */
export interface RenderMessage {
  kind: "nexus:render";
  storyId: string;
  /** Edited args only; the frame merges them over the story's own */
  args: Args;
  theme: PreviewTheme;
  /** Changes when the story should mount again from scratch */
  run: number;
}

/** Frame → page: ready for messages, or a story callback fired. */
export type FrameMessage =
  | { kind: "nexus:ready" }
  | { kind: "nexus:event"; name: string; detail: string };

export const isLibraryMessage = (e: MessageEvent): e is MessageEvent<RenderMessage | FrameMessage> =>
  e.origin === window.location.origin && typeof e.data?.kind === "string" && e.data.kind.startsWith("nexus:");
