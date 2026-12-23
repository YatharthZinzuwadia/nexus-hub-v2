"use client";

/**
 * OPEN CIRCUIT: the shape of every dead end (404 and errors). A trace crosses
 * the screen and stops short. Point at the main button and a wire jumps the
 * gap, which is what pressing it does.
 */

import PublicFrame from "./PublicFrame";
import { TraceText } from "../ui/TraceText";

export default function OpenCircuit({ code, title, body, children }: { code?: string; title: string; body: string; children: React.ReactNode }) {
  return (
    <PublicFrame>
      <div className="open-circuit mx-auto max-w-[760px] text-center">
        {code && (
          <p className="font-trace text-[clamp(6rem,3rem+17vw,15rem)] leading-[0.95] text-ink" aria-hidden>
            <TraceText draw weight={34} spread={500}>
              {code}
            </TraceText>
          </p>
        )}
        <svg viewBox="0 0 760 90" className="mx-auto my-3 w-full overflow-visible" fill="none" aria-hidden>
          <path d="M-900 62H180L212 30H318M442 30H548L580 62H1660" stroke="var(--signal)" strokeWidth="2" strokeLinejoin="miter" />
          <circle cx="328" cy="30" r="9" fill="var(--surface-0)" stroke="var(--gold)" strokeWidth="2.5" />
          <circle cx="432" cy="30" r="9" fill="var(--surface-0)" stroke="var(--gold)" strokeWidth="2.5" />
          <path className="jumper" d="M328 30C348 -14 412 -14 432 30" pathLength={1} stroke="var(--gold)" strokeWidth="2.5" strokeLinecap="butt" />
        </svg>
        <h1 className="display text-ink">{title}</h1>
        <p className="mx-auto mt-3 max-w-[48ch] text-[17px] text-ink-2">{body}</p>
        <div className="mt-8">{children}</div>
      </div>
    </PublicFrame>
  );
}
