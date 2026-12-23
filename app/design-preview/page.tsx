import type { Metadata } from "next";
import { MASKS } from "@/lib/store/theme-store";
import PreviewFrame from "@/app/components/design/PreviewFrame";

export const metadata: Metadata = { title: "Preview", robots: { index: false } };

/**
 * Route: /design-preview?story=<id>
 * One story on its own page. The /design canvas embeds it in a frame, so media
 * queries, dialogs and sheets behave exactly as they do at that window size.
 */
export default async function DesignPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ story?: string; theme?: string }>;
}) {
  const { story, theme } = await searchParams;
  return <PreviewFrame storyId={story ?? ""} theme={MASKS.find((m) => m.id === theme)?.id} />;
}
