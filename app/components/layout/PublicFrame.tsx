"use client";

/**
 * Frame for the signed-out screens: the same board as the workspace behind,
 * the logo and the board colour on top, content free to scroll on short
 * screens so nothing is ever cut off.
 */

import Link from "next/link";
import BoardField from "../board/BoardField";
import { MaskSwitch } from "../ui/MaskSwitch";
import { Logo } from "../ui/TraceText";

export default function PublicFrame({ children, topRight }: { children: React.ReactNode; topRight?: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-background">
      <BoardField />
      <header className="page relative z-10 flex h-[72px] shrink-0 items-center justify-between gap-4 pt-[env(safe-area-inset-top)]">
        <Link href="/" aria-label="NexusHub">
          <Logo />
        </Link>
        <div className="flex items-center gap-3 sm:gap-6">
          {/* The narrowest phones have no room beside "Skip_Intro()" */}
          <div className={topRight ? "max-[359px]:hidden" : ""}>
            <MaskSwitch />
          </div>
          {topRight}
        </div>
      </header>
      <main id="main" className="page relative z-10 flex flex-1 items-center pb-10 pt-4 sm:py-10">
        <div className="w-full">{children}</div>
      </main>
    </div>
  );
}
