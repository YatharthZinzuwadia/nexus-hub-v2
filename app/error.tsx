"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, Home, RefreshCw } from "lucide-react";
import PublicFrame from "./components/layout/PublicFrame";

/** Route error boundary — retry first, details on request, a way home. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PublicFrame>
      <div className="mx-auto max-w-[520px]">
        <div className="panel-raised p-6 sm:p-8">
          <p className="eyebrow mb-4 flex items-center gap-2">
            <span className="status-dot bg-signal" aria-hidden />
            Runtime error
          </p>
          <h1 className="title text-ink">Something broke on this screen</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
            Your data is safe. Try again, and if it keeps happening, head back to the dashboard.
          </p>

          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="mt-5 flex min-h-9 items-center gap-1.5 font-mono text-xs text-ink-3 hover:text-ink"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
            Technical details
          </button>
          {open && (
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-[var(--radius-sm)] border border-line bg-surface-2 p-3 font-mono text-xs text-ink-2">
              {error.message || "Unknown error"}
              {error.digest ? `\n\ndigest: ${error.digest}` : ""}
            </pre>
          )}

          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={reset} className="btn btn-primary">
              <RefreshCw className="h-4 w-4" aria-hidden />
              Try again
            </button>
            <Link href="/dashboard" className="btn btn-secondary">
              <Home className="h-4 w-4" aria-hidden />
              Dashboard
            </Link>
          </div>
        </div>
      </div>
    </PublicFrame>
  );
}
