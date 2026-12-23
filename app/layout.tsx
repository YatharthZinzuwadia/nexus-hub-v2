import type { Metadata, Viewport } from "next";
import { fontVariables } from "./fonts";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { AuthProvider } from "@/lib/providers/auth-provider";
import { ThemeProvider } from "@/lib/providers/theme-provider";
import { QueryProvider } from "@/lib/providers/query-provider";
import { ThemedToaster } from "@/app/components/ui/ThemedToaster";

const SITE_URL = "https://nexus-hub-rho.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "NexusHub, a workspace built like a circuit board",
    template: "%s · NexusHub",
  },
  description:
    "Projects, tasks and files on one circuit board. Every screen is a chip, every project shows its tasks as pins, and nothing is more than a click away.",
  applicationName: "NexusHub",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "NexusHub",
    title: "NexusHub, a workspace built like a circuit board",
    description:
      "Projects, tasks and files on one circuit board. Every screen is a chip and every project shows its tasks as pins.",
  },
  twitter: {
    card: "summary_large_image",
    title: "NexusHub, a workspace built like a circuit board",
    description:
      "Projects, tasks and files on one circuit board. Every screen is a chip and every project shows its tasks as pins.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // lets the tab bar sit above the iPhone home indicator
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0f0c0b" },
    { media: "(prefers-color-scheme: light)", color: "#edece8" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={fontVariables} data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Apply the saved mask before first paint so the white one never flashes black */}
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
