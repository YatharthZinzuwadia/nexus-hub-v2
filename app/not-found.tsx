import Link from "next/link";
import { ArrowLeft, LayoutDashboard } from "lucide-react";
import PublicFrame from "./components/layout/PublicFrame";

/** 404 — says what happened in plain words, then gives two ways out. */
export default function NotFound() {
  return (
    <PublicFrame>
      <div className="mx-auto max-w-[560px] text-center">
        <p className="eyebrow mb-5">Error 404</p>
        <p
          aria-hidden
          className="glitch-text font-mono text-[clamp(88px,22vw,180px)] font-semibold leading-none tracking-[-0.06em] text-ink"
        >
          4<span className="text-signal">0</span>4
        </p>
        <h1 className="title mt-6 text-ink [text-wrap:balance]">This page isn&apos;t on the board</h1>
        <p className="mx-auto mt-3 max-w-[44ch] text-[15px] leading-relaxed text-ink-2 [text-wrap:pretty]">
          The link may be old, or the module moved. Automation now lives under Agents.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-2 sm:flex-row">
          <Link href="/dashboard" className="btn btn-primary btn-lg">
            <LayoutDashboard className="h-4 w-4" aria-hidden />
            Open dashboard
          </Link>
          <Link href="/" className="btn btn-secondary btn-lg">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to start
          </Link>
        </div>
        <p className="mt-10 font-mono text-xs text-ink-3">
          <span className="text-signal">$</span> route --resolve → <span className="text-ink-2">not found</span>
        </p>
      </div>
    </PublicFrame>
  );
}
