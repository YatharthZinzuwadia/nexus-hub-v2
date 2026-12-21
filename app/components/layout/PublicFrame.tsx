"use client";

/**
 * Frame for the signed-out screens (onboarding, sign in, sign up): one
 * particle field + dot grid behind, logo bar on top, content centred but free
 * to scroll on short screens (landscape phones never get clipped).
 */

import Link from "next/link";
import { Terminal } from "lucide-react";
import ParticleField from "../effects/ParticleField";

export default function PublicFrame({
  children,
  topRight,
}: {
  children: React.ReactNode;
  topRight?: React.ReactNode;
}) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-background">
      <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden>
        <ParticleField />
        <div className="dot-field absolute inset-0 opacity-50" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_0%,var(--signal-soft),transparent_70%)]" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background to-transparent" />
      </div>

      <header className="page flex h-16 shrink-0 items-center justify-between pt-[env(safe-area-inset-top)]">
        <Link href="/" className="flex items-center gap-2.5" aria-label="NexusHub">
          <span className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] bg-signal text-signal-ink shadow-[var(--glow-red)]">
            <Terminal className="h-4 w-4" strokeWidth={2.25} />
          </span>
          <span className="font-mono text-[13px] font-semibold tracking-[0.18em] text-ink">
            NEXUS<span className="text-signal">HUB</span>
          </span>
        </Link>
        {topRight}
      </header>

      <main id="main" className="page flex flex-1 items-center py-8 sm:py-12">
        <div className="w-full">{children}</div>
      </main>
    </div>
  );
}
