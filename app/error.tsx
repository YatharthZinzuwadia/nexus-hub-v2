"use client";

import { useEffect } from "react";
import Link from "next/link";
import OpenCircuit from "./components/layout/OpenCircuit";

/** Something threw while drawing a page: try again first, details on request. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <OpenCircuit title="Something came loose" body="This page stopped working. Your data is safe. Try again, or go back to the dashboard.">
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" onClick={reset} className="bridge btn btn-primary btn-lg">
          Try again
        </button>
        <Link href="/dashboard" className="btn btn-secondary btn-lg">
          Go to the dashboard
        </Link>
      </div>
      <details className="mx-auto mt-8 max-w-[560px] text-left">
        <summary className="mx-auto w-fit cursor-pointer py-2 text-ink-2 hover:text-ink">What went wrong, in detail</summary>
        <pre className="panel mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words p-5 font-mono text-[14px] text-ink-2">
          {error.message || "Unknown error"}
          {error.digest ? `\n\nDigest: ${error.digest}` : ""}
        </pre>
      </details>
    </OpenCircuit>
  );
}
