import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from "next/font/google";
import localFont from "next/font/local";

// Self-hosted by next/font: no render-blocking Google CSS, no layout shift.
// Shared by the site (app/layout.tsx) and Storybook (.storybook/preview.tsx).

/**
 * NexusHub's own typeface: every stroke runs at 0, 45 or 90 degrees, the way
 * copper is routed. Titles, big numbers and chip labels only. Drawn in
 * lib/type/trace-glyphs.json, built by scripts/build-trace-font.py.
 */
const trace = localFont({
  variable: "--font-trace-face",
  display: "swap",
  src: [
    { path: "../public/fonts/nexushub-trace-300.woff2", weight: "300" },
    { path: "../public/fonts/nexushub-trace-400.woff2", weight: "400" },
    { path: "../public/fonts/nexushub-trace-700.woff2", weight: "700" },
  ],
});

/** Reading and controls. Its letterforms are drawn to never be mistaken for each other. */
const reading = Atkinson_Hyperlegible_Next({
  variable: "--font-reading-face",
  subsets: ["latin"],
  display: "swap",
});

/** Paths, code and shortcuts. */
const code = Atkinson_Hyperlegible_Mono({
  variable: "--font-code-face",
  subsets: ["latin"],
  display: "swap",
});

/** Goes on <html>, because the theme tokens on :root read these variables. */
export const fontVariables = `${trace.variable} ${reading.variable} ${code.variable}`;
