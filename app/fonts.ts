import { Geist, IBM_Plex_Mono } from "next/font/google";

// Self-hosted by next/font: no render-blocking Google CSS, no layout shift.
// Shared by the site (app/layout.tsx) and Storybook (.storybook/preview.tsx).

/** Reading and controls: the original NexusHub sans. */
export const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

/** The terminal voice: titles, labels, data and code. */
export const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});
