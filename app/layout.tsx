import type { Metadata, Viewport } from "next";
import { Geist, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { AuthProvider } from "@/lib/providers/auth-provider";
import { ThemeProvider } from "@/lib/providers/theme-provider";
import { QueryProvider } from "@/lib/providers/query-provider";
import { ThemedToaster } from "@/app/components/ui/ThemedToaster";

// Self-hosted by next/font: no render-blocking Google CSS, no layout shift
// Geist for reading and controls (the original NexusHub sans), Plex Mono for the terminal voice
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const SITE_URL = "https://nexus-hub-rho.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "NexusHub — a developer workspace with agents built in",
    template: "%s · NexusHub",
  },
  description:
    "Projects, tasks and files in one terminal-styled workspace, with agents that triage your board, audit your repos and plan your week.",
  applicationName: "NexusHub",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "NexusHub",
    title: "NexusHub — a developer workspace with agents built in",
    description:
      "Projects, tasks and files in one workspace, with agents that triage, audit and plan.",
  },
  twitter: {
    card: "summary_large_image",
    title: "NexusHub — a developer workspace with agents built in",
    description:
      "Projects, tasks and files in one workspace, with agents that triage, audit and plan.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // lets the tab bar sit above the iPhone home indicator
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0e0c0c" },
    { media: "(prefers-color-scheme: light)", color: "#fbf9f9" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${plexMono.variable}`} data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint so light mode never flashes dark */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=JSON.parse(localStorage.getItem('nexus-theme')||'{}').state?.theme||'dark';if(t==='system'){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.setAttribute('data-theme',t)}catch(e){}`,
          }}
        />
      </head>
      <body
        suppressHydrationWarning={true}
        className="antialiased"
      >
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>
              {children}
              <ThemedToaster />
              <Analytics />
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
